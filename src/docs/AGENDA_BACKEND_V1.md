# AgendaApiV1 — Backend, ciclo 007 (21/12/2026)

**Estado:** implementação testada em PostgreSQL 17.12 nativo, API HTTP local com upstream fixture. Proposta para revisão na branch de backend; nenhuma migração aplicada ao Supabase real, nenhum deploy. Base `f9a99c43fe07bdb7273a2cd7424e52506a4cfa92` (v0.0.69); contrato Skip `src/services/agenda/types.ts` e regra em `src/services/agenda/agendaApi.ts`. O frontend não foi modificado.

## Cinco métodos

O adapter HTTP futuro usa os tipos existentes, não precisa inventar novos campos. Todos os métodos exigem JWT da sessão Supabase Auth em `Authorization: Bearer ...`; todas as respostas são `ApiResultV1<T>` (`success`, `message`, `data?`). Use `Content-Type: application/json` nas requisições POST. O código de erro 409/403/etc acompanha o envelope; o adapter deve ler o envelope mesmo quando `response.ok === false`, nunca apresentar sucesso on network failure.

| AgendaApiV1 | HTTP | RPC Supabase interna da camada v1 |
|---|---|---|
| `listAgendamentos(filtros?)` | GET `/v1/agenda/appointments?companyId=&unitId=&date=&staffId=` (omitir filtros vazios) | `erp_agenda_list_v1` |
| `createAgendamento(payload)` | POST `/v1/agenda/appointments` | `erp_agenda_create_v1` |
| `updateStatus(payload)` | POST `/v1/agenda/appointments/status` | `erp_agenda_update_status_v1` |
| `getDisponibilidade(payload)` | POST `/v1/agenda/availability` | `erp_agenda_availability_v1` |
| `checkConflito(payload)` | POST `/v1/agenda/conflicts` | `erp_agenda_conflicts_v1` |

Os POSTs recebem diretamente os payloads definidos pela Skip: `CriarAgendamentoPayloadV1`, `AtualizarStatusPayloadV1`, `ConsultarDisponibilidadePayloadV1`, e candidato de conflito. O servidor infere empresa pela unidade; resolve `service: ServiceType` em serviço ativo por unidade; usa o preço em centavos do catálogo, retornando `price` em reais. Os IDs persistentes são UUIDs (não os IDs demo `apt_...`, etc.). A unidade tem timezone IANA, inicialmente America/Sao_Paulo, configurável antes de ter agenda. A criação e leitura retornam todos os campos `AppointmentRecord`, incluindo `historyLog`. `idempotencyKey` aceita texto de 1 a 200 caracteres. Se omitida, o servidor gera comando, mas o adapter deve SEMPRE gerar e conservar uma chave por intenção para permitir retry após resposta incerta. A repetição devolve o estado atual da reserva, sem uma nova reserva.

### Conflitos e status

- A mensagem de sobreposição de horário é exatamente `Conflito de horário: Este profissional já possui atendimento reservado nesta vaga.`. Intervalos [início,fim); 08:00 + 120 ocupa 08:00 e 09:00 e termina às 10:00. A disponibilidade é consultiva sobre o profissional, não garantia de capacidade de serviço/recurso; confirmação sempre transacional. O servidor escolhe automaticamente um recurso ativo compatível quando o serviço exige recurso; o contrato existente não tem recurso explícito. Capacidade é o número de vagas ativas do serviço.
- O backend bloqueia também o mesmo profissional simultâneo entre unidades da **mesma empresa**. Para conflito em filial sem acesso, retorna somente `success:false,message:AGENDA_CONFLICT_MESSAGE`, sem divulgar agendamento. Para conflitos visíveis, `data` tem `ConflitoV1[]` e `janela` em minutos como no adapter da Skip. O resultado de disponibilidade retorna `SlotV1[]` com `livre` ou `ocupado`.
- Ações: `start` confirmado/reagendado → in_progress; `complete` confirmado/reagendado/em andamento → completed; `cancel` confirmado/reagendado/em andamento → cancelled; `no_show` confirmado/reagendado → no_show; `reschedule` confirmado/reagendado → rescheduled. Estados terminais não reabrem. Cancelamento/falta liberam a vaga. Repetição de status terminal é no-op. Profissionais autorizados podem iniciar/concluir os próprios; gerente/recepção/admin/proprietário têm permissões conforme módulo/unidade e MFA administrativo. A conclusão **não gera receita ou evento real Meu Bichu** nesta fase; transações financeiras e outbox são pendentes, não simuladas pela API.
- O limite de listagem é 500 e, se excedido, o servidor informa para restringir por filtros (sem truncamento silencioso). Paginação por cursor depende de contrato aditivo futuro. Disponibilidade/reagendamento usam janelas válidas em minutos; a jornada/feriados ainda precisam ser definidos no catálogo operacional. Data filtrada por dia de **início** do agendamento, não data de término. Horários ambíguos/inexistentes em transições de fuso são recusados. Cadastros e recursos ainda são provisionados somente por backend privilegiado; não há CRUD administrativo público neste ciclo.

## Executar e validar

A partir da raiz do repositório: `cd tests/backend-db && npm ci --ignore-scripts && npm test && npm run test:native`. Os testes carregam os arquivos diretamente de `supabase/migrations/`. Conferir a saída `33/33 verificações aprovadas.` e `Contrato: 20/20 verificações aprovadas.`; o teste nativo simula apenas o schema Auth/JWT, usa conexões PostgreSQL reais concorrentes. Em outra sessão, a partir da raiz, `cd backend && npm ci --ignore-scripts && npm test`. A API HTTP encaminha o token ao PostgREST, utiliza chave pública, nunca service_role, e falha de forma fechada em respostas inválidas. Testes HTTP usam upstream fixture; não são integração real Supabase.

Futuro Railway: raiz do repositório (inclui `supabase/functions/_shared/`), comando `node backend/agenda-server.mjs`, configurar `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `ALLOWED_ORIGINS` e `PORT` no serviço. `/health` apenas processo. Não configurar produção antes de homologação. Nenhum endereço publicado existia naquele ciclo. Veja CICLO 013 abaixo.

## Próxima integração com Skip

Após PR revisado e autorização expressa do proprietário, confirmar aplicação das migrações **apenas em homologação**, Auth real, PostgREST, RLS grants, timezone, ids UUID dos registros fictícios e RPCs. Só então criar `HttpAgendaApiV1`, apontar para ambiente homologado, manter `buildLocalAgendaAdapter` como modo demo explícito; nunca fazer fallback silencioso para mock quando operação real falhar. Validar agendamento de 120 minutos, conflitos, ciclo de atendimento, login revogado, refresh e persistência com dados fictícios. Não alterar frontend até a autorização de Marcos.


## Migrações e segurança (ordem obrigatória)

- `supabase/migrations/20261221131332_erp_foundation.sql`
- `supabase/migrations/20261221131340_erp_authorization.sql`
- `supabase/migrations/20261221131346_erp_agenda_kernel.sql`
- `supabase/migrations/20261221131354_erp_agenda_api_v1.sql`

A primeira cria empresas/unidades/membros; a segunda amplia perfis, verifica sessão, AAL2 e autorização; a terceira cria catálogo, agenda, vínculos e restrições de exclusão concorrentes; a quarta instala os cinco RPCs estáveis e retira a execução direta dos dois RPCs legados. Não publicar com apenas parte da sequência aplicada. RLS e grants explícitos nas 13 tabelas públicas; funções privilegiadas em `erp_private`, fora dos schemas expostos. Não adicionar `erp_private` à Data API. Os cinco RPCs públicos são SECURITY INVOKER e exigem sessão real e autorização na base de dados. A autenticação JWT efetiva deve ser homologada com Supabase Auth/PostgREST; o gateway usa chave publishable/anon e o Bearer original.

Antes de executar no ambiente autorizado: inventariar schema/histórico de migrações e verificar ausência de conflitos; conferir configurações Data API, extensões, auth.sessions e grants; criar backup e testar restauração em ambiente isolado. Executar os quatro arquivos via CLI de migrações em ordem; verificar migration list, advisors de segurança/desempenho e teste Auth/RPC com dados fictícios (incluindo duas empresas). Não executar em produção nesta etapa. Em caso de falha, parar antes de liberar a aplicação e restaurar o backup em homologação; depois de dados persistidos, não usar DROP TABLE como rollback indiscriminado. Preparar migração compensatória preservando dados ou restaurar snapshot com plano de reconciliação aprovado.

Referências oficiais: https://supabase.com/docs/guides/api/securing-your-api e https://supabase.com/docs/guides/database/postgres/row-level-security. CLI 3.7.0 usada apenas para criar os nomes dos arquivos de migração. Neste ambiente não há Docker/Supabase local completo; advisors e verificação de migração pela CLI com banco Supabase ficam para homologação. Nenhuma chave real está inclusa.


## CICLO 013 — API real de homologação

Base URL exclusiva: `https://eddsdxfoassauccpzbie.supabase.co/functions/v1/erp-agenda`. As cinco rotas/payloads permanecem iguais, com esse prefixo fixo. O cliente deve conservar o prefixo ao construir a URL, verificar origem e caminho exatos antes de enviar JWT, sem redirecionamentos. `GET /health` retorna saúde do processo, não certifica o banco. A Edge Function não usa service_role; a validação de JWT e sessão/permissão é obrigatória em cada RPC, via PostgREST real. Origens de navegador: localhost:5173 e eventuais origens HTTPS explicitamente autorizadas por configuração `ERP_AGENDA_ALLOWED_ORIGINS`. Não habilitar wildcard. A aplicação de migrações foi feita no projeto gratuito dedicado, com ledger remoto específico (ver [HOMOLOGACAO_AGENDA.md](./HOMOLOGACAO_AGENDA.md)). O backend Node permanece executável para Railway futuro, não publicado. A autorização atual permite à Skip conectar as telas exclusivamente à homologação; sem merge/main/deploy em produção.
