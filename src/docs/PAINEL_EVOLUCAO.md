# Painel de Evolução Técnica — ERP Meu Bichu (Fases 00–19)

> Status por fase do documento mestre "MEU BICHU ERP 2.0". Atualizado na Fase 00 (auditoria),
> referente ao estado original do código (v0.0.50). Sem banco de dados conectado: tudo em
> estado em memória (`src/contexts/` + `src/data/`).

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
    também segue no header `Idempotency-Key`).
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
- **QA deste ciclo**: lint (oxlint do lockfile) **0 erros / 0 avisos**, typecheck limpo,
  build de produção limpo, harness do adapter **8/8 casos OK** (`npm run test:agenda`,
  fora do build). Nenhuma migração, nenhum arquivo de `supabase/` alterado, nenhuma
  chamada real ao Supabase, nenhuma regra de lint silenciada.
- **Pendências deste ciclo**: conectar as telas da agenda (`AgendaView` /
  `AppStateContext`) ao adapter real **após homologação autorizada por Marcos**; publicar
  o ambiente de homologação e definir `VITE_AGENDA_API_BASE_URL`; validação cruzada do
  contrato com o ChatGPT (o doc `AGENDA_BACKEND_V1.md` dele vive na branch `dev/chatgpt`,
  não neste workspace).

## CICLO 006 — Correção final: 7 avisos de lint (issue #4, comentário 7852136103)
