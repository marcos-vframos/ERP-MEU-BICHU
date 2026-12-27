# Contrato da API v1 de Agenda — adapter HTTP (CICLOS 007 e 009)

> **Estado honesto:** o adapter HTTP da API v1 de agenda está **implementado e testado com
> RESPOSTAS CONTROLADAS** (fetch simulado) — **aguardando homologação autorizada** e,
> portanto, **NÃO representa integração real**. Nenhuma tela o importa; sem ambiente de
> homologação configurado, ele não é usado automaticamente (sem fallback silencioso
> real→demo ou demo→real: o modo ativo continua sendo o estado local via
> `AppStateContext` / `buildLocalAgendaAdapter`).
>
> Responsabilidades: backend da API v1 — **ChatGPT** (branch `dev/chatgpt`, PR #5, commit
> `542cdca`; contrato publicado em `src/docs/AGENDA_BACKEND_V1.md` **naquela branch**).
> Adapter HTTP frontend — **Skip** (CICLOS 007 e 009). Protocolo de coexistência: `AGENTS.md`.

## O que existe em `src/services/agenda/`

- **`types.ts`** — contrato tipado da API v1, espelhando 1:1 os tipos de domínio reais de
  `src/types/petErp.ts` (nada inventado): `AgendamentoV1` (= `AppointmentRecord`),
  `SlotV1`, `ConsultarDisponibilidadePayloadV1` / `DisponibilidadeV1`, `ConflitoV1`,
  `CriarAgendamentoPayloadV1` / `AtualizarStatusPayloadV1`, `ApiResultV1<T>` e a interface
  `AgendaApiV1`. Fonte da verdade — o adapter HTTP não adiciona campos.
- **`agendaApi.ts`** — regra de conflito pura (`findAgendaConflicts`), `slotToMinutes`,
  constante de mensagem de conflito (`AGENDA_CONFLICT_MESSAGE`, reutilizada pelo adapter
  HTTP — texto nunca duplicado) e `buildLocalAgendaAdapter` (**modo demonstração**,
  permanece como caminho ativo).
- **`httpAgendaApi.ts`** — `HttpAgendaApiV1` / `buildHttpAgendaApi(deps)`:
  implementação HTTP de `AgendaApiV1`, com dependências injetáveis (`HttpAgendaApiDeps`).
- **`validators.ts`** (CICLO 009, novo) — validação de conteúdo **por método**:
  `validateContentForMethod(método, result)` confere que o `data` de um envelope de
  sucesso corresponde ao esperado para aquele método (lista de `AgendamentoV1`,
  `AgendamentoV1`, `data` ausente no `updateStatus`, `DisponibilidadeV1`, `ConflitoV1[]`;
  divergente → falha fechada `AGENDA_API_CONTENT_MESSAGE`).
- **`__tests__/httpAgendaApi.harness.ts`** + **`__tests__/run-agenda-tests.ts`** — harness
  de respostas controladas (detalhes abaixo).

## Endpoints consumidos pelo `HttpAgendaApiV1`

| Método | Caminho                          | Uso                                          |
| ------ | -------------------------------- | -------------------------------------------- |
| GET    | `/v1/agenda/appointments`        | `listAgendamentos(filtros?)` — omitir vazios |
| POST   | `/v1/agenda/appointments`        | `createAgendamento(payload)`                 |
| POST   | `/v1/agenda/appointments/status` | `updateStatus(payload)`                      |
| POST   | `/v1/agenda/availability`        | `getDisponibilidade(payload)`                |
| POST   | `/v1/agenda/conflicts`           | `checkConflito(payload)`                     |

Regras implementadas (CICLO 007 + correções da auditoria no CICLO 009, PR #5):

- **baseUrl validada antes de qualquer requisição** — `isValidBaseUrl` exige URL absoluta
  `http`/`https`; baseUrl ausente/vazia/malformada → falha fechada
  (`AGENDA_API_INVALID_BASE_URL_MESSAGE`) sem chamar fetch (checagem no início do
  `request`, antes de obter token ou disparar rede).
- **Rotas internas APENAS** — `request` aceita caminho relativo (resolvido contra a
  baseUrl) ou URL absoluta da MESMA origem da baseUrl; URL final em origem diferente →
  requisição bloqueada (`AGENDA_API_FOREIGN_ORIGIN_MESSAGE`) e **o JWT NUNCA é enviado**
  (o token só é obtido/enviado depois da checagem de origem).
- **JWT nas rotas internas** — `Authorization: Bearer <access_token>` da sessão Supabase
  Auth (obtido via supabase-js existente, `supabase.auth.getSession()`). Sem sessão: falha
  explícita `AGENDA_API_SESSION_MESSAGE` ("Sessão expirada — faça login novamente"), sem
  fallback silencioso para mock. Nunca `service_role`, nunca chave hardcoded.
- **Exceções convertidas em falha fechada** — falha lançada por `getSessionToken` ou por
  `response.text()` NÃO propaga: vira `ApiResultV1` de falha
  (`AGENDA_API_UNAVAILABLE_MESSAGE`), sem exceção não tratada.
- **Status HTTP de erro NUNCA é sucesso** — com `response.ok === false` (400/403/409/500
  etc.) o resultado é SEMPRE `success: false`, mesmo que o corpo traga
  `{ success: true }` (o corpo pode contribuir com a mensagem; em 409 sem mensagem
  específica vale `AGENDA_CONFLICT_MESSAGE`).
- **POSTs** com `Content-Type: application/json` e os payloads tipados existentes.
- **Envelope `ApiResultV1<T>`** (`{ success, message, data? }`): resposta não-JSON ou
  envelope sem `success`/`message` tipáveis → **falha fechada**; rede caída → **falha
  fechada**; nunca sucesso apresentado em falha de rede.
- **Validação de conteúdo POR MÉTODO** — sucesso (2xx + envelope true) com `data`
  divergente do esperado para o método (lista de `AgendamentoV1`, `AgendamentoV1` com
  id, `DisponibilidadeV1` com slots, `ConflitoV1[]`) → falha fechada.
- **Conflito (409)** — mensagem reutilizada de `AGENDA_CONFLICT_MESSAGE` ("Conflito de
  horário: Este profissional já possui atendimento reservado nesta vaga.") + `ConflitoV1[]`
  - janela em minutos quando o servidor retorna.
- **Idempotência SEM header** — a chave NÃO vai mais no header `Idempotency-Key` (removido
  na auditoria): viaja APENAS no JSON do payload (`idempotencyKey`). UMA chave por
  intenção: gere com `withIdempotencyKey(payload)` uma vez e conserve o objeto retornado,
  reenviando-o em TODOS os retries da mesma operação — o adapter nunca regenera a chave
  de um payload que já a traz.

## Modo de uso (quando a homologação for autorizada por Marcos)

```ts
import { buildHttpAgendaApi, withIdempotencyKey } from '@/services/agenda/httpAgendaApi'
import { supabase } from '@/lib/supabase/client'

// A URL base entra por env var quando o ambiente existir — NUNCA hardcoded.
const api = buildHttpAgendaApi({
  baseUrl: import.meta.env.VITE_AGENDA_API_BASE_URL,
  getSessionToken: async () => {
    const { data } = await supabase.auth.getSession()
    return data.session?.access_token ?? null
  },
})
// Intenção única: a MESMA chave de idempotência em todos os retries.
const intent = withIdempotencyKey(payload)
const res = await api.createAgendamento(intent)
// retry da mesma operação:
const retry = await api.createAgendamento(intent)
```

**Sem `baseUrl` de homologação configurada, NÃO usar o adapter automaticamente** — o modo
demonstração (`buildLocalAgendaAdapter`) segue ativo, e nenhuma tela mudou de caminho de
dados. A ocupação visual proporcional à duração dos blocos da grade da agenda
(`AgendaWeekGrid`) não foi tocada.

## Testes do adapter (respostas controladas — NÃO é integração real)

- **Execução (comando exato, a partir da raiz do projeto):**

  ```
  npx tsx src/services/agenda/__tests__/run-agenda-tests.ts
  ```

  O package.json é protegido (só o Marcos edita) — o comando NÃO é script npm; vive aqui,
  no comentário do topo do harness e no `PAINEL_EVOLUCAO.md`.

- **`src/services/agenda/__tests__/httpAgendaApi.harness.ts`** — harness leve em
  TypeScript puro (sem vitest/jest; nada no app importa este arquivo, então ele fica fora
  do build de produção). Headers são lidos **em minúsculas** (`new Headers(...).entries()`
  normalizado) e o corpo é comparado pelas **chaves reais do JSON** (`Object.keys`),
  nunca por string crua.
- Cobre, com `fetch` simulado injetado em `HttpAgendaApiDeps.fetchImpl` (15 casos):
  1. envelope de sucesso (200 + `ApiResultV1`);
  2. envelope 409 com conflito (mensagem exata + `ConflitoV1[]` + janela do servidor);
  3. resposta não-JSON → falha fechada;
  4. rede caída (fetch lança) → falha fechada;
  5. sessão ausente → falha de sessão explícita (fetch nem é chamado);
  6. GET omitindo filtros vazios;
  7. envelope inválido (200 sem `success`/`message`) → falha fechada;
  8. **sem header `Idempotency-Key`** — a chave só no JSON do payload;
  9. **retry conservando a MESMA chave** de idempotência (chave por intenção);
  10. **baseUrl inválida** → falha antes de qualquer requisição (fetch nunca chamado);
  11. **JWT nunca enviado a origem externa** (URL fora da baseUrl → bloqueada, sem token);
  12. **erro HTTP nunca é sucesso** (400/403/409/500/502 com envelope `{success:true}` →
      `success:false`);
  13. **conteúdo divergente por método** → falha fechada;
  14. **exceção de `getSessionToken`** → falha fechada, sem propagação;
  15. **exceção de `response.text()`** → falha fechada, sem propagação.
- **Isto é teste do ADAPTER, não integração real**: valida o comportamento do cliente
  HTTP contra respostas fabricadas. Nenhuma chamada ao Supabase, nenhuma migração,
  nenhum endereço público — o backend do ChatGPT (branch `dev/chatgpt`) permanece
  intocado e fora do escopo deste ciclo.

## Garantias

- Nenhum endpoint inventado além do contrato; nenhum campo paralelo criado (regra
  AGENTS.md, seção 5).
- Modo demo e modo real explicitamente separados: `buildLocalAgendaAdapter` (demo, ativo)
  vs. `buildHttpAgendaApi` (real, inativo até homologação autorizada).
- Nenhuma regra de lint silenciada; QA obrigatório antes do commit.


## Atualização — Ciclo 007 (ChatGPT)

O texto anterior descreve a preparação do frontend no CICLO 002. Agora a API foi implementada e testada localmente no backend, proposta em branch separada; **ainda não publicada nem conectada às telas**. O contrato TypeScript permanece inalterado. Ver [Agenda API v1 — backend](./AGENDA_BACKEND_V1.md) para os cinco endpoints, autenticação, payloads, idempotência e testes. Somente após homologação autorizada e provisionamento real de UUIDs, a Skip pode conectar o adapter e telas; continuar distinguindo modo demo de modo real.


## CICLO 016 — integração de agenda real

O ERP mantém demonstração isolada. O botão "Agenda de homologação" abre `/homologacao/agenda`: login Supabase real e acesso limitado às unidades autorizadas; nenhuma sessão demo acessa o banco. 
A base do gateway é fixada ao projeto de homologação; rotas são concatenadas ao prefixo sem descartá-lo. O formulário envia somente o payload documentado e conserva a chave por intenção enquanto o formulário permanece aberto. O catálogo não possui fallback: seleciona unidade ativa explícita e apenas dados autorizados por RLS. A API responde status, disponibilidade e conflito. Ver `HOMOLOGACAO_AGENDA.md`.
