# Contrato da API v1 de Agenda — adapter HTTP (CICLO 007)

> **Estado honesto:** o adapter HTTP da API v1 de agenda está **implementado e testado com
> RESPOSTAS CONTROLADAS** (fetch simulado) — **aguardando homologação autorizada** e,
> portanto, **NÃO representa integração real**. Nenhuma tela o importa; sem ambiente de
> homologação configurado, ele não é usado automaticamente (sem fallback silencioso
> real→demo ou demo→real: o modo ativo continua sendo o estado local via
> `AppStateContext` / `buildLocalAgendaAdapter`).
>
> Responsabilidades: backend da API v1 — **ChatGPT** (branch `dev/chatgpt`, PR #5, commit
> `542cdca`; contrato publicado em `src/docs/AGENDA_BACKEND_V1.md` **naquela branch**).
> Adapter HTTP frontend — **Skip** (CICLO 007). Protocolo de coexistência: `AGENTS.md`.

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
- **`httpAgendaApi.ts`** (CICLO 007, novo) — `HttpAgendaApiV1` / `buildHttpAgendaApi(deps)`:
  implementação HTTP de `AgendaApiV1`, com dependências injetáveis (`HttpAgendaApiDeps`).

## Endpoints consumidos pelo `HttpAgendaApiV1`

| Método | Caminho                          | Uso                                          |
| ------ | -------------------------------- | -------------------------------------------- |
| GET    | `/v1/agenda/appointments`        | `listAgendamentos(filtros?)` — omitir vazios |
| POST   | `/v1/agenda/appointments`        | `createAgendamento(payload)`                 |
| POST   | `/v1/agenda/appointments/status` | `updateStatus(payload)`                      |
| POST   | `/v1/agenda/availability`        | `getDisponibilidade(payload)`                |
| POST   | `/v1/agenda/conflicts`           | `checkConflito(payload)`                     |

Regras implementadas (do contrato `AGENDA_BACKEND_V1.md`):

- **JWT em toda chamada** — `Authorization: Bearer <access_token>` da sessão Supabase Auth
  (obtido via supabase-js existente, `supabase.auth.getSession()`). Sem sessão: falha
  explícita `AGENDA_API_SESSION_MESSAGE` ("Sessão expirada — faça login novamente"), sem
  fallback silencioso para mock. Nunca `service_role`, nunca chave hardcoded.
- **POSTs** com `Content-Type: application/json` e os payloads tipados existentes.
- **Envelope `ApiResultV1<T>`** (`{ success, message, data? }`) lido **mesmo quando
  `response.ok === false`** (409/403 etc. trazem o envelope). Resposta não-JSON ou
  envelope sem `success`/`message` tipáveis → **falha fechada**; rede caída → **falha
  fechada**; nunca sucesso apresentado em falha de rede.
- **Conflito (409)** — mensagem reutilizada de `AGENDA_CONFLICT_MESSAGE` ("Conflito de
  horário: Este profissional já possui atendimento reservado nesta vaga.") + `ConflitoV1[]`
  - janela em minutos quando o servidor retorna.
- **Idempotência** — `createAgendamento` gera UMA chave por intenção (quando o payload não
  traz) e o chamador a CONSERVA em retries da mesma operação: o retry reenvia a MESMA
  chave e a repetição devolve o estado atual, sem nova reserva. A chave também vai no
  header `Idempotency-Key`.

## Modo de uso (quando a homologação for autorizada por Marcos)

```ts
import { buildHttpAgendaApi } from '@/services/agenda/httpAgendaApi'
import { supabase } from '@/lib/supabase/client'

// A URL base entra por env var quando o ambiente existir — NUNCA hardcoded.
const api = buildHttpAgendaApi({
  baseUrl: import.meta.env.VITE_AGENDA_API_BASE_URL,
  getSessionToken: async () => {
    const { data } = await supabase.auth.getSession()
    return data.session?.access_token ?? null
  },
})
const res = await api.createAgendamento(payload)
```

**Sem `baseUrl` de homologação configurada, NÃO usar o adapter automaticamente** — o modo
demonstração (`buildLocalAgendaAdapter`) segue ativo, e nenhuma tela mudou de caminho de
dados. A ocupação visual proporcional à duração dos blocos da grade da agenda
(`AgendaWeekGrid`) não foi tocada.

## Testes do adapter (respostas controladas — NÃO é integração real)

- **`src/services/agenda/__tests__/httpAgendaApi.harness.ts`** — harness leve em
  TypeScript puro (o projeto não tem suíte de testes ativa; nada no app importa este
  arquivo, então ele fica fora do build de produção). Execução: **`npm run test:agenda`**.
- Cobre, com `fetch` simulado injetado em `HttpAgendaApiDeps.fetchImpl`:
  1. envelope de sucesso (200 + `ApiResultV1`);
  2. envelope 409 com conflito (mensagem exata + `ConflitoV1[]` + janela do servidor);
  3. resposta não-JSON → falha fechada;
  4. rede caída (fetch lança) → falha fechada;
  5. sessão ausente → falha de sessão explícita (fetch nem é chamado);
  6. retry conservando a MESMA `idempotencyKey`;
  7. GET omitindo filtros vazios;
  8. envelope inválido (200 sem `success`/`message`) → falha fechada.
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
