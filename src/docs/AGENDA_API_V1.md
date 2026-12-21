# Contrato da API v1 de Agenda — preparação do frontend (CICLO 002)

> **Estado honesto:** a API v1 de agenda NÃO existe. Nenhuma chamada de rede foi criada,
> nenhuma integração foi simulada. Este módulo é apenas o contrato tipado + os pontos de
> encaixe, para que a troca futura (estado local → HTTP) não toque nas telas.
> Responsabilidade do backend da API v1: ChatGPT (protocolo AGENTS.md, seção 3).

## O que foi criado

`src/services/agenda/` (novo, importado por ninguém ainda — é camada de encaixe):

- **`types.ts`** — contrato tipado da futura API v1, espelhando 1:1 os tipos de domínio
  reais de `src/types/petErp.ts` (nada inventado):
  - `AgendamentoV1` = `AppointmentRecord` (entidade agendamento)
  - `SlotV1` (slot: data + HH:mm + duração + profissional + unidade + status livre/ocupado)
  - `ConsultarDisponibilidadePayloadV1` / `DisponibilidadeV1` (disponibilidade)
  - `ConflitoV1` (conflito: agendamento causador + janela em minutos)
  - `CriarAgendamentoPayloadV1` / `AtualizarStatusPayloadV1` (espelham as assinaturas de
    `createAppointment` / `updateAppointmentStatus` do `AppStateContext`)
  - `ApiResultV1<T>` (formato de resposta, igual ao `{ success, message }` de hoje)
  - `AgendaApiV1` — interface completa da API v1 (listar, criar, atualizar status,
    disponibilidade, checar conflito)

- **`agendaApi.ts`** — pontos de encaixe sem comportamento novo:
  - `LOCAL_AGENDA_SOURCE` / `REMOTE_AGENDA_SOURCE_V1` — etiquetas de fonte de dados
    (a remota está explicitamente marcada como "não implementada");
  - `slotToMinutes` — regra pura (HH:mm → minutos), extraída 1:1 da usada hoje;
  - `findAgendaConflicts` — regra de conflito extraída 1:1 da checagem de sobreposição
    de `createAppointment` (AppStateContext ~L1107–1124), como função pura reutilizável;
  - `buildLocalAgendaAdapter(deps)` — implementa `AgendaApiV1` sobre o estado local
    **injetado** (leitura + delegação às ações do contexto). **Nenhuma tela o usa** —
    é o ponto de encaixe: quando a API v1 existir, um `HttpAgendaApiV1` implementa a
    mesma interface com fetch real e o contexto passa a delegar a ele.

## Como plugar a API v1 quando ela existir (roteiro)

1. O backend (ChatGPT) publica os endpoints da API v1 de agenda conforme o contrato
   `AgendaApiV1` (mesmos payloads e formatos de resposta).
2. Cria-se `src/services/agenda/httpAgendaApi.ts` implementando `AgendaApiV1` com `fetch`.
3. O `AppStateContext` passa a obter dados/ações via essa implementação (injeção em
   `buildLocalAgendaAdapter` → substituída pela HTTP), preservando idempotência
   (`CriarAgendamentoPayloadV1.idempotencyKey`) e a mensagem de conflito
   (`AGENDA_CONFLICT_MESSAGE`).
4. As telas (`AgendaView`, `AgendaWeekGrid`, `AgendamentoOnlineView`, `AtendimentoView`)
   não mudam: continuam lendo o contexto.

## Garantias desta preparação

- Nenhuma chamada de rede, nenhum endpoint inventado, nenhuma simulação de integração.
- Nenhuma tela, fluxo ou dado mudou de comportamento (aditivo, sem importadores).
- Tipos extraídos dos tipos reais de domínio — não há campos paralelos inventados
  (regra AGENTS.md, seção 5).


## Atualização — Ciclo 007 (ChatGPT)

O texto anterior descreve a preparação do frontend no CICLO 002. Agora a API foi implementada e testada localmente no backend, proposta em branch separada; **ainda não publicada nem conectada às telas**. O contrato TypeScript permanece inalterado. Ver [Agenda API v1 — backend](./AGENDA_BACKEND_V1.md) para os cinco endpoints, autenticação, payloads, idempotência e testes. Somente após homologação autorizada e provisionamento real de UUIDs, a Skip pode conectar o adapter e telas; continuar distinguindo modo demo de modo real.
