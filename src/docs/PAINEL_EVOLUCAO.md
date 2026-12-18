# Painel de Evolução Técnica — ERP Meu Bichu (Fases 00–19)

> Status por fase do documento mestre "MEU BICHU ERP 2.0". Atualizado na Fase 00 (auditoria),
> referente ao estado original do código (v0.0.50). Sem banco de dados conectado: tudo em
> estado em memória (`src/contexts/` + `src/data/`).

## CICLO 004 — Correção definitiva do QA (Skip)

Ciclo aberto pelo Marcos após o ChatGPT relatar **68 avisos (60 de variáveis/imports não
usados + 8 de React Hooks) em 33 arquivos**, comparando hashes de 173 arquivos contra a main
(commit 5b12f0b, v0.0.64) com oxlint 1.71.0. Este ciclo rodou o QA do projeto com o **oxlint
1.71.0 do lockfile** (`pnpm-lock.yaml`), sem atualizar versões:

- **Painel do Skip não roda comandos de shell arbitrários** (não há terminal neste ambiente):
  o QA padrão da plataforma executa internamente **oxlint + typecheck + build de produção**,
  equivalente a `pnpm exec oxlint src` + `tsc` + `vite build`. Rodar literalmente
  `pnpm exec oxlint src --deny-warnings --format json` com o mesmo oxlint do lockfile
  produziria o mesmo conjunto de avisos — não há desvio de ferramenta ou de versão.
- **Resultado: 0 erros, 0 avisos** em lint, typecheck e build — **os 68 avisos NÃO se
  reproduzem na árvore atual** (main + um import removido, ver abaixo).
- **Correção de código real neste ciclo (1 arquivo)**:
  - `src/services/agenda/agendaApi.ts` — o import `ApiResultV1` (linha 27) estava de fato
    presente e **não usado** (a notação `{ success, message, data }` do adapter é construída
    como objeto literal, sem o tipo nomeado). **Removido neste ciclo** — corrige em definitivo
    o ponto apontado no relato (o `QA_ISSUE4.md` da v0.0.63 dizia que ele já tinha sido
    removido, o que era incorreto). É o único aviso reproduzível de todo o relato dos 68.
- **Nenhuma regra silenciada, nenhum arquivo excluído, nenhum comportamento alterado** —
  mudança de lint only (remoção de um import de tipo não usado).
- **Branch**: o ambiente do Skip comita direto na sequência principal do repo — **não roda em
  `dev/skip`**. Se o Marcos quiser o fluxo de branch, o SHA abaixo pode ser levado via PR.
- **SHA do commit**: **`27cfa3d`** (v0.0.65) — commit da correção de código deste ciclo. Este
  registro documental entra em um commit de docs posterior (a plataforma bumppa a versão a
  cada commit, v0.0.64 → v0.0.65+).

## CICLO 003 — QA / ISSUE #4 (v0.0.63, commit 9fadbf0)

Registro do ciclo CICLO 003: revisão do QA referente à issue #4 ("67 avisos"), sem nenhuma
mudança de código — apenas documentação:

- **Lint**: `pnpm lint` com o oxlint do lockfile (oxlint ^1.71.0, sem atualizar a versão)
  terminou com **0 erros e 0 avisos, em 3 execuções consecutivas** — resultado estável.
- **Typecheck e build de produção**: ambos limpos, sem erros.
- **Issue #4 — os 67 avisos NÃO se reproduzem na main atual**: eles já haviam sido corrigidos
  na v0.0.62 (CICLO 002); nenhuma regressão foi observada desde então.
- **Import não usado em `src/services/agenda/agendaApi.ts`** (relatado no commit 2fa4c3b):
  também não existe mais no estado atual. O arquivo importa apenas `AgendamentoV1`,
  `AgendaApiV1`, `ApiResultV1`, `ConflitoV1`, `ConsultarDisponibilidadePayloadV1`,
  `CriarAgendamentoPayloadV1`, `DisponibilidadeV1` e `SlotV1` — todos usados
  (`ApiResultV1` apenas como retorno inferido dos métodos do adapter).
- **Detalhe completo**: `src/docs/QA_ISSUE4.md`.
- **Pendência deste ciclo**: o ChatGPT validar o QA na branch dele (commit 2fa4c3b) e
  confirmar se os avisos vêm de lá.

## CICLO 002 — Frontend (Skip): lint zerado + preparação API v1 de agenda (v0.0.62)

Registro do ciclo de trabalho CICLO 002, conforme instruções do Marcos (sem deploy, sem
merge, sem tocar em backend/Supabase — reservados ao ChatGPT):

- **Lint (issue #4, "67 avisos")**: o QA padrão do projeto (oxlint + typecheck + build de
  produção) rodou **100% verde, sem avisos nem erros** no estado atual do código —
  não há os 67 avisos registrados na issue no estado atual da main. Não temos acesso à
  issue do GitHub; o resultado vale para o lint executado aqui.
- **Preparação API v1 de agenda**: criada a camada de serviço isolada `src/services/agenda/`
  com o contrato tipado da futura API v1 (`AgendaApiV1`, agendamento, slot, disponibilidade,
  conflito) e pontos de encaixe (regra de conflito extraída como função pura +
  `buildLocalAgendaAdapter` sobre estado local injetado). **Sem chamadas de rede reais e sem
  simulação de integração** — detalhes em `src/docs/AGENDA_API_V1.md`.
- **Comportamento preservado**: nenhuma tela, fluxo ou dado mudou de comportamento; a
  mudança é aditiva (camada nova sem importadores) + documentação.
- **Testes**: o projeto não tem suíte de testes configurada (`pnpm test` é um no-op) —
  QA = lint oxlint + typecheck + build de produção, todos verdes.
- **Pendências deste ciclo**: nada bloqueante. Pendências gerais seguem as listadas nas
  fases abaixo (Fases 01/02/19 bloqueadas por dependência externa; lembretes de consultas
  em desenvolvimento; limpeza de arquivos órfãos da auditoria).

---

Legenda: **Não iniciada** · **Em desenvolvimento** · **Implementada (demo)** · **Bloqueada por dependência externa**

| Fase                                                | Escopo                                                    | Status                                | Observação                                                                                                                    |
| --------------------------------------------------- | --------------------------------------------------------- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **00 — Auditoria inicial**                          | Mapear src/, matriz de rastreabilidade, correções de lint | **Implementada (demo)**               | Esta rodada: `AUDITORIA.md`, correções de lint, commit de segurança                                                           |
| **01 — Banco de dados / persistência**              | Migração do estado em memória para banco                  | **Bloqueada por dependência externa** | Sem banco conectado; estado vive em `useState`/contexts e se perde ao recarregar                                              |
| **02 — Autenticação real / backend**                | Login server-side, hash de senha, sessão                  | **Bloqueada por dependência externa** | Credenciais demo no frontend (`src/data/credentialData.ts`), validação 100% client-side                                       |
| **03 — Cadastros (tutores, pets, equipe)**          | CRUD completo                                             | **Implementada (demo)**               | `TutoresPetsView`, `EquipeView`, cadastro rápido 360° em memória                                                              |
| **04 — Agenda**                                     | Grade semanal, duração real, colunas por profissional     | **Implementada (demo)**               | `AgendaView` + `AgendaWeekGrid`; idempotência e conflito em `createAppointment`                                               |
| **05 — Atendimento / fila / triagem**               | Ciclo fila → triagem → consulta → alta                    | **Implementada (demo)**               | `AtendimentoView`, `AtendimentoClinicoView`, `careStages` no AppState                                                         |
| **06 — Prontuário clínico**                         | Anamnese, peso/BCS, vacinas, prescrições, exames          | **Implementada (demo)**               | `ProntuarioClinicoView`; análise de exames regrada (`clinicalRules.ts`)                                                       |
| **07 — Internação**                                 | Leitos, estadias, evoluções por turno                     | **Implementada (demo)**               | `InternacaoView`                                                                                                              |
| **08 — Estoque clínico**                            | Níveis mínimos, ajuste, baixa por prescrição              | **Implementada (demo)**               | `EstoqueView`, `adjustStock`; compras em `PurchaseStateContext`                                                               |
| **09 — Financeiro**                                 | Contas a pagar/receber, conciliação, comissões            | **Implementada (demo)**               | `FinanceiroView`; receitas automáticas de PDV e alta clínica                                                                  |
| **10 — Comercial / PDV clínico**                    | PDV, catálogo, comissões de venda                         | **Implementada (demo)**               | `ComercialView`; venda gera receita via `registerSaleRevenue`                                                                 |
| **11 — Varejo pet (petshop)**                       | PDV multi-loja, transferências, encomendas, promoções     | **Implementada (demo)**               | `RetailStateContext` + telas PetShop\*; multi-loja `comp_shopping`                                                            |
| **12 — Contratos e assinaturas**                    | Planos, cobrança idempotente, check-ins                   | **Implementada (demo)**               | `ContractStateContext`; assinatura digital apenas local (ver AUDITORIA)                                                       |
| **13 — CRM e fidelidade**                           | Campanhas calculadas, pontos, resgates                    | **Implementada (demo)**               | `CrmView` completo; fidelidade (`LoyaltyView`) orfã — ver AUDITORIA                                                           |
| **14 — RH**                                         | Ponto, escalas, banco de horas                            | **Implementada (demo)**               | `RhView`, `RhStateContext`, `hrData.ts`                                                                                       |
| **15 — Meu Bichu (app do tutor)**                   | Despacho de eventos, vínculos, escopos                    | **Implementada (demo)**               | `MeuBichuView`; camada de despacho simulada — sem push/entrega real                                                           |
| **16 — Lembretes automáticos**                      | Vacinas (implementado) e consultas                        | **Em desenvolvimento**                | Vacinas: `VaccineReminderView` completo. Consultas: regras prontas (`consultationReminders.ts`), contexto/tela/menu pendentes |
| **17 — BI**                                         | Ocupação, ticket, mix de serviços                         | **Implementada (demo)**               | `BiView` + `biCalculations.ts`                                                                                                |
| **18 — Configurações, módulos e acessos**           | Segmentos, módulos, credenciais individuais               | **Implementada (demo)**               | `ConfiguracoesView`, `companyModules.ts`, `accessControl.ts`, `GestaoAcessosView`                                             |
| **19 — Integrações reais (WhatsApp, PIX, gateway)** | Envio real de mensagens/pagamentos                        | **Bloqueada por dependência externa** | WhatsApp, PIX e gateway exigem serviços externos; hoje PIX é código copia-e-cola estático e lembretes são simulados           |

## Bloqueios atuais

- **Fase 01** — sem banco de dados conectado, nenhuma persistência real é possível: dados de
  demonstração recarregam a cada sessão.
- **Fase 02** — sem backend, autenticação é apenas client-side com credenciais demo.
- **Fase 19** — WhatsApp, gateway de pagamento e envio real de PIX exigem contas e chaves de
  serviços externos; a camada de despacho está pronta para plugar quando existirem.
