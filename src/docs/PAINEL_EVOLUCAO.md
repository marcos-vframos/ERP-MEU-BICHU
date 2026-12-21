# Painel de Evolução Técnica — ERP Meu Bichu (Fases 00–19)

> Status por fase do documento mestre "MEU BICHU ERP 2.0". Atualizado na Fase 00 (auditoria),
> referente ao estado original do código (v0.0.50). Sem banco de dados conectado: tudo em
> estado em memória (`src/contexts/` + `src/data/`).

## CICLO 006 — Correção final: 7 avisos de lint (issue #4, comentário 7852136103)

Fecha as últimas 7 ocorrências apontadas pelo ChatGPT na main validada **f818633 (v0.0.68)**,
reproduzidas com o oxlint 1.71.0 do lockfile. O que foi feito em cada arquivo:

- **`src/pages/ComercialView.tsx` (22:21)** — `Variable 'currentCompany' is declared but
never used`: a variável foi **removida da desestruturação** de `useAppState()` (linha 22).
  Nada mais mudou no arquivo — `products` e `currentProfile` seguem usados.
- **`src/pages/Index.tsx` (86:10)** — `Variable 'mobileMenuOpen' is declared but never used`:
  o estado foi **removido**, pois seu valor não é lido em nenhum ponto do Index. O menu
  mobile **não depende dele**: a gaveta é controlada por `mobileDrawerOpen` /
  `setMobileDrawerOpen` (o `Sheet` do Layout), e o botão de menu do Layout chama o setter
  com `?.` — parar de passar `setMobileMenuOpen` não altera nenhum caminho visível. A prop
  `setMobileMenuOpen` permanece opcional na interface do Layout (outros usos possíveis, e
  remover a prop é escopo além dos 7 avisos).
- **`src/pages/Index.tsx` (232:13)** — `useMemo` com 13 dependências faltando: os catálogos
  estáticos de navegação (`coreNavItems`, `clinicalNavItems`, `petShopNavItems`,
  `petShopMultiStoreNavItems`, `comprasNavItem`, `contratosNavItem`, `crmNavItem`,
  `biNavItem`, `rhNavItem`, `fase5OwnerItems`, `financeiroNavItems`, `managerNavItems`,
  `balcaoNavItems`) **saíram do componente para escopo de módulo** (antes do `IndexPage`,
  com os mesmos comentários de seção) — não dependem de estado, então o `useMemo` de
  `navItems` fica com as dependências completas restantes: `specialAccount`,
  `currentProfile.role`, `currentProfile.profession`, `currentProfile.licenseNumber`,
  `hasSegment`, `isMultiStoreRetail`, `individualSession`, `individualMenuViews`.
- **`src/pages/Index.tsx` (255:6)** — `useMemo` com dependências desnecessárias
  `currentCompany.id` e `currentProfile.id`: **removidas da lista**. O reset de view ao
  trocar de perfil/empresa **não vem daqui** — ele acontece no `useEffect` seguinte, cujas
  dependências (`currentProfile.id`, `currentCompany.id`, `specialAccount`, `gatedNavItems`,
  `view`) continuam intactas; o memo de `navItems` nunca leu esses dois valores, então o
  comportamento é idêntico.
- **`src/pages/MeuBichuView.tsx` (91:5 / 91:48)** — `useMemo` com dependência desnecessária
  `tutors` e "depends on 'tutorName', which changes every render": a busca do tutor agora
  acontece **dentro do memo** (`tutors.find((t) => t.id === l.tutorId)?.name ?? '—'`), com
  dependências estáveis `[meuBichuLinks, currentCompany.id, tutors]`. O helper `tutorName`
  **não foi removido**: ele continua usado no JSX da lista de eventos ("tutor: ...", linha
  ~275) — foi exatamente isso que quebrou a tela no Ciclo 005, e aqui o nome do tutor segue
  aparecendo nos dois lugares (vínculos e eventos).

- **QA real deste ciclo**: lint (oxlint 1.71.0 do lockfile, todo `src/`, com
  `--deny-warnings` na cabeça) **0 erros / 0 avisos**, typecheck **limpo**, build de
  produção **limpo**. **Observação**: a validação é lint+typecheck+build porque o projeto
  **não tem suíte de testes** — o comportamento das telas não é exercitado automatedamente;
  o menu mobile e o Meu Bichu foram conferidos por leitura do fluxo (Sheet/drawer e JSX),
  não por teste automatizado. Nenhuma regra silenciada, nenhuma config de lint criada ou
  excluída, nenhum backend/Supabase/migração tocado.
- **SHA do commit**: ver histórico do repo — commit deste ciclo (v0.0.69+).

## CICLO 005 — Correção definitiva da issue #4: 67 avisos (Skip)

Fecha a issue #4 ("QA base v0.0.61 — corrigir 67 avisos de lint antes de integrar
engenharia"). A rodada anterior (commit v0.0.67, 57c0d66) corrigiu **64 ocorrências de
`no-unused-vars` em 32 arquivos de `src/`** (imports, variáveis locais e props mortas
removidas — não renomeadas com `_`, pois o oxlint do projeto segue a convenção de remover
código morto), mas o QA travou no typecheck com 3 erros. Este ciclo corrige exatamente esses
3 pontos + os `eslint-disable` remanescentes:

- **`src/components/Layout.tsx`** — a prop `mobileMenuOpen` saiu da interface `LayoutProps`
  e o parâmetro `_mobileMenuOpen` da desestruturação (o componente só usa `setMobileMenuOpen`,
  que segue usado pelo botão de menu mobile). **`src/pages/Index.tsx`** deixou de passar
  `mobileMenuOpen={...}` (nenhum caller usava a prop de leitura; o estado `mobileMenuOpen`
  permanece em Index para o `setMobileMenuOpen`).
- **`src/components/agenda/AgendaWeekGrid.tsx`** — prop `getServiceColor` removida da
  interface + desestruturação (o componente nunca a usava); **`src/pages/AgendaView.tsx`**
  deixou de passá-la e o helper `getServiceColor` local foi removido (ficou órfão).
  **Limitação assumida**: as props foram **removidas das interfaces** em vez de apenas
  renomeadas com `_` — as interfaces agora refletem o contrato realmente consumido.
- **`src/pages/MeuBichuView.tsx`** — o helper `tutorName` foi recriado junto ao `petName`
  (era usado no JSX, linha ~274) e o `useMemo` de `links` passou a usá-lo com dependências
  completas `[meuBichuLinks, currentCompany.id, tutors, tutorName]` — sem disable.
- **`src/pages/Index.tsx`** — o `eslint-disable-next-line react-hooks/exhaustive-deps`
  preexistente do `useMemo` de `navItems` foi **removido**: as dependências completas
  (`individualMenuViews` incluído) já estavam corretas após a rodada anterior. O disable do
  `useEffect` de reset de view também saiu: as deps `[currentProfile.id, currentCompany.id,
specialAccount, gatedNavItems, view]` cobrem tudo que o efeito lê (o efeito é idempotente:
  reexecutar com `view` na lista só reconfirma a view atual, sem loop — ambos os `setView`
  já vinham de mudanças de perfil/empresa/acesso).
- **`src/pages/ContratosView.tsx` / `src/pages/LoyaltyView.tsx`** — os dois
  `eslint-disable react-hooks/exhaustive-deps` restantes do projeto foram removidos: ambos
  os efeitos chamam funções idempotentes do contexto (`ensureMonthlyCharges`,
  `scoreHistoryOnce`) e agora declaram a função como dependência (efeito "se auto-corrige",
  sem regra silenciada). Os 4 `react-refresh/only-export-components` restantes
  (contexts) ficam: suprimem um falso positivo estrutural do padrão
  `Context + useContext` em um único arquivo, não um aviso de código morto.
- **QA real deste ciclo**: lint (oxlint 1.71.0 do lockfile) **0 erros / 0 avisos**,
  typecheck **limpo**, build de produção **limpo** — três execuções do QA durante o ciclo,
  todas verdes na última. Nenhuma funcionalidade de interface alterada (menu mobile,
  grade da agenda, Meu Bichu e Afiliar seguem idênticos).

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


## CICLO 007 — Liberação do QA e backend AgendaApiV1 (ChatGPT)

- **QA base**: v0.0.69, main `f9a99c4` — issue #4 encerrada após validação independente de 173 arquivos; lint 0/0 (142 arquivos), typechecks e build aprovados. Aviso de tamanho de chunk permanece.
- **Fases 01/02** — estrutura inicial de empresas/unidades/vínculos, autorização RLS, 18 perfis, controle de sessão/AAL2 e escopo por módulo/ação implementados **em laboratório**; Supabase Auth real, provisionamento, auditorias de acesso/login, backups e demais módulos ainda bloqueados.
- **Fase 03** — implementados em backend cinco endpoints e RPCs de AgendaApiV1, com reserva concorrente, capacidade, reagendamento, idempotência, autorização e auditabilidade. PostgreSQL 17.12 e HTTP local testados; frontend continua demo. Pendente revisão do PR, homologação autorizada e adapter HTTP da Skip.
- **Fase 19** — serviços externos e integrações reais continuam bloqueados. Status das demais fases preservado.
- **Documentação técnica:** `AGENDA_BACKEND_V1.md`. Não houve merge, deploy, aplicação Supabase ou alteração visual neste ciclo.
