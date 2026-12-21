# Painel de Evolução Técnica — ERP Meu Bichu (Fases 00–19)

> Status por fase do documento mestre "MEU BICHU ERP 2.0". Atualizado na Fase 00 (auditoria),
> referente ao estado original do código (v0.0.50). Sem banco de dados conectado: tudo em
> estado em memória (`src/contexts/` + `src/data/`).

## CICLO 009 — Correções da auditoria do ChatGPT sobre o adapter HTTP da agenda (PR #5)

Correção dos oito defeitos reproduzidos pela auditoria do ChatGPT registrada no PR #5 do
repo `marcos-vframos/ERP-MEU-BICHU`, sobre o adapter HTTP da agenda v1 (v0.0.70). Nenhuma
tela mudou; `buildLocalAgendaAdapter` (modo demo) segue ativo e sem instanciação do
adapter real; nada de `supabase/` nem do trabalho do ChatGPT (`dev/chatgpt`) foi tocado.

- **Arquivos**:
  - `src/services/agenda/httpAgendaApi.ts` — (1) header `Idempotency-Key` REMOVIDO: a
    chave viaja APENAS no JSON do payload; (2) `withIdempotencyKey()` — UMA chave por
    intenção, conservada pelo chamador em todos os retries da mesma operação (o adapter
    nunca regenera a chave de um payload que já a traz); (3) `isValidBaseUrl` — baseUrl
    validada (absoluta http/https) ANTES de qualquer requisição, inclusive antes de obter
    token; (4) `request` restrito a rotas internas: URL final em origem diferente da
    baseUrl → requisição bloqueada (`AGENDA_API_FOREIGN_ORIGIN_MESSAGE`) e JWT NUNCA
    enviado; (5) status HTTP 4xx/5xx NUNCA viram sucesso, mesmo com envelope
    `{success:true}` no corpo (o corpo só contribui com a mensagem); (6) validação de
    conteúdo POR MÉTODO via `validators.ts`; (7) exceções de `getSessionToken` e de
    `response.text()` convertidas em falha fechada do `ApiResultV1` (nunca propagam).
  - `src/services/agenda/validators.ts` (novo) — `validateContentForMethod(método, result)`
    e validadores por entidade (`AgendamentoV1`, `SlotV1`, `DisponibilidadeV1`,
    `ConflitoV1`): cada método da API valida que o payload retornado corresponde ao
    esperado para ele — `listAgendamentos` exige `AgendamentoV1[]`, `createAgendamento`
    exige `AgendamentoV1`, `updateStatus` exige `data` ausente, `getDisponibilidade` exige
    `DisponibilidadeV1` (slots com status livre/ocupado) e `checkConflito` exige
    `ConflitoV1[]` (janela em minutos). Divergência → falha fechada
    (`AGENDA_API_CONTENT_MESSAGE`); validação de forma só se aplica ao envelope de SUCESSO
    (falha do servidor preserva o `data` original, ex.: `ConflitoV1[]` no 409).
  - `src/services/agenda/__tests__/httpAgendaApi.harness.ts` — corrigido conforme a
    auditoria: headers lidos em MINÚSCULAS (`new Headers(...).entries()` normalizado) e
    corpo comparado pelas CHAVES REAIS do JSON (`Object.keys`), nunca por string crua.
    Agora são 15 casos: os 7 base do CICLO 007 + um caso por defeito da auditoria
    (header a mais; chave regenerada em retry; baseUrl inválida; JWT a origem externa;
    sucesso em HTTP de erro 400/403/409/500/502; conteúdo divergente por método; exceção
    de getSessionToken; exceção de response.text).
  - `src/services/agenda/__tests__/run-agenda-tests.ts` (novo) — runner standalone
    (package.json é protegido, só o Marcos edita).
  - `src/docs/AGENDA_API_V1.md` — regras do adapter atualizadas (sem header, chave por
    intenção, baseUrl validada, rotas internas, erro HTTP nunca sucesso, validação por
    método, exceções fechadas) e comando de execução documentado. Os documentos
    compartilhados conflitantes (`AGENDA_BACKEND_V1.md` e afins, do ChatGPT) NÃO foram
    alterados — pendente autorização do Marcos.
- **Comando executável dos testes da agenda** (a partir da raiz do projeto):

  ```
  npx tsx src/services/agenda/__tests__/run-agenda-tests.ts
  ```

- **O que foi executado neste ciclo (resultados REAIS deste ambiente)**: pipeline de QA
  do painel — lint (oxlint do lockfile) **0 erros / 0 avisos**, typecheck (`tsc`) limpo
  e build de produção (`vite build`) limpo, na rodada final após 3 rodadas com erros de
  TypeScript corrigidos (nomes divergentes de `validators.ts`, `request` ausente do tipo
  `HttpAgendaApiV1`, genérico do `updateStatus`, fixture com action inexistente).
  Nenhuma regra de lint silenciada.
- **O que NÃO pôde ser executado neste ambiente**: o harness NÃO foi executado aqui
  (painel sem shell e sem `tsx` instalado — `node_modules` fora do workspace do painel).
  Portanto o resultado honesto dos 15 casos é **"NÃO EXECUTADO NESTE AMBIENTE"** —
  **NÃO há qualquer afirmação de "15/15" ou "8/8 aprovados" sem execução real**. Rodar o
  comando acima (requer `npx tsx`, que baixa o runner sob demanda) e registrar o resultado
  real no ciclo seguinte; o registro v0.0.70 ("8/8 casos OK, `npm run test:agenda`")
  também não teve execução verificável e permanece sem valor de prova.
- **Pendências deste ciclo**: executar o harness com o comando acima no ambiente do
  Marcos (ou CI) e registrar o resultado real; validação cruzada com o ChatGPT (os
  validadores POR MÉTODO devem ser conferidos contra o contrato
  `AGENDA_BACKEND_V1.md` da branch `dev/chatgpt`); conectar as telas da agenda ao
  adapter real somente após homologação autorizada por Marcos, com
  `VITE_AGENDA_API_BASE_URL` definida.

## CICLO 007 — Integração da agenda (frontend): adapter HTTP da API v1

Implementação do adapter HTTP do contrato `AgendaApiV1` (CICLO 007, instrução do Marcos),
respeitando integralmente os tipos existentes em `src/services/agenda/types.ts` e a regra
de conflito/adapter local em `agendaApi.ts` — **sem conectar ao Supabase real** (homologação
ainda não autorizada). O backend da API v1 é do ChatGPT (branch `dev/chatgpt`, PR #5, commit
`542cdca`) e permanece intocado.

- **Arquivos**:
  - `src/services/agenda/httpAgendaApi.ts` (novo) — `HttpAgendaApiV1` / `buildHttpAgendaApi(deps)`,
    implementando os cinco métodos do contrato: `listAgendamentos` (GET
    `/v1/agenda/appointments` com filtros opcionais vazios omitidos), `createAgendamento`
    (POST `/v1/agenda/appointments`), `updateStatus` (POST `/v1/agenda/appointments/status`),
    `getDisponibilidade` (POST `/v1/agenda/availability`), `checkConflito` (POST
    `/v1/agenda/conflicts`). JWT via `getSessionToken` injetado (implementação de produção
    usa o supabase-js existente, `supabase.auth.getSession()`); POSTs com
    `Content-Type: application/json`; envelope `ApiResultV1` lido mesmo com
    `response.ok === false`; falha fechada em JSON quebrado, envelope inválido, rede caída
    e sessão ausente ("Sessão expirada — faça login novamente"); conflito 409 com a
    mensagem exata reutilizada de `AGENDA_CONFLICT_MESSAGE` + `ConflitoV1[]` + janela em
    minutos; idempotencyKey gerada UMA vez por intenção e conservada em retries (a chave
    viaja APENAS no JSON do payload — o header `Idempotency-Key` foi REMOVIDO no CICLO 009).
  - `src/services/agenda/__tests__/httpAgendaApi.harness.ts` (novo) — harness leve em
    TypeScript puro com `fetch` simulado, cobrindo: envelope de sucesso, 409 com conflito,
    resposta não-JSON, rede caída, sessão ausente, retry conservando a MESMA
    idempotencyKey, GET omitindo filtros vazios e envelope inválido. **É teste do adapter,
    NÃO integração real** — o projeto não tem suíte de testes ativa e nada no app importa
    este arquivo (fica fora do build de produção).
  - `src/docs/AGENDA_API_V1.md` (atualizado) — modo de uso do `HttpAgendaApiV1`, regras do
    contrato, estado honesto: "implementado e testado com respostas controladas; aguardando
    homologação autorizada — NÃO representa integração real".
- **Separação demo/real EXPLÍCITA**: `buildLocalAgendaAdapter` segue como modo demonstração
  e caminho ativo (estado local via `AppStateContext`); `buildHttpAgendaApi` só é usado com
  `baseUrl` de homologação configurada — **não há fallback silencioso real→demo nem
  demo→real**, e nenhuma tela mudou de caminho de dados. A URL base entrará por env var
  (`VITE_AGENDA_API_BASE_URL`) quando autorizada — nunca hardcoded, sem endereço público.
  A ocupação visual proporcional dos blocos da grade (`AgendaWeekGrid`) não foi tocada.
- **QA deste ciclo (corrigido no CICLO 009, item 11 da auditoria)**: lint (oxlint do
  lockfile) **0 erros / 0 avisos**, typecheck limpo, build de produção limpo. O registro
  original "harness do adapter **8/8 casos OK** (`npm run test:agenda`)" **NÃO teve
  execução verificável** (o script `test:agenda` não existiu no `package.json` e o painel
  não executa o harness): trata-se de **"NÃO EXECUTADO NESTE AMBIENTE"** — ver CICLO 009.
  Nenhuma migração, nenhum arquivo de `supabase/` alterado, nenhuma chamada real ao
  Supabase, nenhuma regra de lint silenciada.
- **Pendências deste ciclo**: conectar as telas da agenda (`AgendaView` /
  `AppStateContext`) ao adapter real **após homologação autorizada por Marcos**; publicar
  o ambiente de homologação e definir `VITE_AGENDA_API_BASE_URL`; validação cruzada do
  contrato com o ChatGPT (o doc `AGENDA_BACKEND_V1.md` dele vive na branch `dev/chatgpt`,
  não neste workspace).

## CICLO 006 — Correção final: 7 avisos de lint (issue #4, comentário 7852136103)
