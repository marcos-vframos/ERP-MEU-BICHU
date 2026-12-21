# Painel de Evolução Técnica — ERP Meu Bichu (Fases 00–19)

> Status por fase do documento mestre "MEU BICHU ERP 2.0". Atualizado na Fase 00 (auditoria),
> referente ao estado original do código (v0.0.50). Sem banco de dados conectado: tudo em
> estado em memória (`src/contexts/` + `src/data/`).

## CICLO 015 — Transferência integral do desenvolvimento ao ChatGPT

CICLO 015 encerra as intervenções do **Skip** no repositório `marcos-vframos/ERP-MEU-BICHU`:
a partir deste ciclo, o **ChatGPT assume integralmente o desenvolvimento** (front, serviços e
o que mais for necessário), sob direção do Marcos (Proprietário). O histórico abaixo dos
ciclos 011, 010, 009 e 007 é preservado SEM alteração — de ambos os lados, nunca substituído.
O guia completo de transição está em `TRANSFERENCIA_CHATGPT.md` (raiz do repositório).

- **Base deste ciclo**: v0.0.78 (commit `c2d8e15`), QA verde. Versão resultante: **v0.0.79**.
- **Correções deste ciclo** (auditoria do ChatGPT no PR #5, comentário 7924438081):
  - `src/services/agenda/__tests__/httpAgendaApi.harness.ts` — caso
    `testRotasOficiaisEredirect`: o mock único `data: []` para as cinco rotas oficiais
    contradizia a validação de conteúdo POR MÉTODO do adapter (create exige `AgendamentoV1`,
    status exige `data` ausente, availability exige `DisponibilidadeV1` coerente com a janela
    solicitada) e fazia 3 asserções do caso falharem; corrigido com resposta POR ROTA (como
    `testMetodoDerivadoDaRota` já faz), com grade completa da janela curta (09:00–09:30,
    1 slot alinhado a opensAt). **Sem silenciar regras de lint, sem desativar validações e
    sem excluir arquivos da análise** — o adapter/validadores NÃO foram enfraquecidos.
- **Validação final da integração real (verificada, não reescrita)**: as 5 rotas oficiais
  sobre `https://eddsdxfoassauccpzbie.supabase.co/functions/v1/erp-agenda` (whitelist em
  `httpAgendaApi.ts`); JWT real de `supabase.auth.getSession()` via `getSupabaseSessionToken`
  (`agendaMode.tsx`) — sessão ausente bloqueia (`AGENDA_API_SESSION_MESSAGE`) e logout volta
  ao modo DEMO; disponibilidade validada por coerência (grade completa); 409 exibido como
  erro real, sem fallback silencioso demo↔real; idempotência por intenção (`withIdempotencyKey`,
  chave conservada em retries, chave só de espaços rejeitada antes de token/fetch);
  persistência pós-recarga por re-listagem do backend; blocos de 120 min = 2 slots verticais
  preservados em `AgendaWeekGrid`.
- **Testes do harness (26 casos)**: ESCRITOS E COMPILANDO; **NÃO EXECUTADOS NESTE AMBIENTE**
  (painel sem shell/`tsx`) — jamais declarados como aprovados sem execução real. Comando
  (a partir da raiz do projeto):

  ```
  npx tsx src/services/agenda/__tests__/run-agenda-tests.ts
  ```

- **QA executado neste ciclo (resultados REAIS)**: lint (oxlint do lockfile) **0 erros /
  0 avisos**, typecheck (`tsc`) limpo e build de produção (`vite build`) limpo, antes do
  commit. Nenhuma regra de lint silenciada; nada em `supabase/`, migrações ou backend do
  ChatGPT; sem merge e sem deploy.
- **Transferência**: ver `TRANSFERENCIA_CHATGPT.md` na raiz (arquitetura, o que funciona de
  verdade vs. demo vs. incompleto, bugs conhecidos, variáveis de ambiente, endereço de
  homologação, como rodar QA/harness e regras de coexistência).

## CICLO 011 — Fechamento das correções da reauditoria (PR #5, comentário 7918885549)

Fechamento do CICLO 011 sobre o adapter HTTP da agenda v1 (base v0.0.74, commit 5617fb0).
Escopo: apenas frontend/serviços — nada de `supabase/`, migrações, backend nem dos
documentos conflitantes do ChatGPT (`dev/chatgpt`). Os cinco métodos oficiais da agenda,
o modo demonstração (`buildLocalAgendaAdapter`) e todas as funcionalidades existentes
foram preservados.

- **Correções deste ciclo**:
  - `src/services/agenda/__tests__/httpAgendaApi.harness.ts` — linha 425 (erro de
    TypeScript): o harness passava `apiMethod` num objeto literal que não declara a
    propriedade (`AgendaRequestOptionsV1` só aceita `body` — o método lógico é derivado
    da rota, nunca informado pelo chamador); corrigido REMOVENDO o campo das chamadas de
    teste (não redeclarado no tipo, o que reintroduziria a divergência auditada).
    Linha 650: expectativa da contagem de fetch corrigida para os TRÊS fetches válidos
    (só as URLs de loopback aceitas disparam requisição). Casos das SEIS divergências
    presentes e coerentes com a correção 4 (grade completa da disponibilidade):
    (a) `request` encapsulada sem contorno da idempotência — POST direto sem chave falha
    antes de token/fetch; (b) método lógico deduzido da rota oficial (cada rota validada
    pelo seu método, conteúdo errado rejeitado); (c) chave exigida em toda criação antes
    de token ou fetch; (d) chave só de espaços (inclusive tab/newline) rejeitada antes de
    token/fetch; (e) UUID v7 aceito e comparação case-insensitive (solicitação uppercase
    × resposta lowercase); (f) slots com duração exata + QUANTIDADE esperada
    (`floor((closesAt−opensAt)/duração)`), ALINHAMENTO a `opensAt` e SEQUÊNCIA sem
    lacunas/sobreposições — grade completa é a exigência da correção 4.
  - `src/services/agenda/validators.ts` — `isCoerenteComSolicitacao` elevada à regra da
    GRADE COMPLETA: quantidade exata esperada, cada slot `i` começando exatamente em
    `opensAt + i·duração` (alinha, sem lacuna, sem repetição, sem sobreposição, dentro
    da janela) e duração exata por slot. Casos de testes antigos com grades parciais
    foram ajustados para janelas cuja resposta é a grade completa esperada.
- **Testes do harness**: 26 casos (7 base do CICLO 007 + 8 do CICLO 009 + 6 do CICLO 010
  - 5 do CICLO 011). Comando (a partir da raiz do projeto):

  ```
  npx tsx src/services/agenda/__tests__/run-agenda-tests.ts
  ```

- **O que foi executado neste ciclo (resultados REAIS deste ambiente)**: pipeline de QA
  do painel — lint (oxlint) 0 erros / 0 avisos, typecheck (`tsc`) limpo e build de
  produção (`vite build`) limpo. Os 26 casos do harness estão ESCRITOS E COMPILANDO,
  NÃO EXECUTADOS NESTE AMBIENTE (painel sem shell/`tsx`) — executar com o comando
  acima na máquina do Marcos ou em CI antes de declarar qualquer "N/N aprovados".
- **Pendências deste ciclo**: executar o harness no ambiente do Marcos/CI e registrar o
  resultado real dos 26 casos; conectar as telas ao adapter real somente após
  homologação autorizada por Marcos, com `VITE_AGENDA_API_BASE_URL` definida.

## CICLO 010 — Reauditoria do ChatGPT sobre o adapter HTTP da agenda (PR #5, comentário 7916232247)

Reauditoria com 13 pontos do ChatGPT sobre o adapter HTTP da agenda v1 (base v0.0.71).
Escopo do Marcos: apenas frontend/serviços — NADA de `supabase/`, migrações, backend, nem
dos documentos conflitantes do ChatGPT (`AGENDA_BACKEND_V1.md` etc., branch `dev/chatgpt`).
O modo demonstração (`buildLocalAgendaAdapter`) segue como ÚNICO caminho ativo: nenhuma
tela instancia o adapter HTTP real e não há fallback demo↔real.

- **Arquivos alterados**:
  - `src/services/agenda/__tests__/httpAgendaApi.harness.ts` — import `ApiResultV1` REMOVIDO
    (linha 28, ponto 1 da reauditoria — o arquivo compila sem ele); teste 409 REESCrito
    (ponto 8): conflito VISÍVEL (`checkConflito`) → 200 + `success:true` + `ConflitoV1[]`
    com a janela em minutos; conflito BLOQUEADO (`createAgendamento` sobreposto) → 409 +
    `success:false` + **sem data**; colisão de chave idempotente (409 com mensagem própria)
    preservada sem virar conflito de horário; falso positivo do teste JWT corrigido
    (ponto 9): a chamada INTERNA legítima é verificada AGORA com `Authorization: Bearer …`
    presente (o teste anterior acusava JWT indevido por contagem de fetch malfeita);
    NOVOS casos: rejeição de reserva sem chave válida (ausente/vazia/não-string/>200 —
    sem fetch e sem leitura de token), duas intenções distintas → chaves distintas,
    HTTPS obrigatório com HTTP só em loopback (6 URLs rejeitadas + 3 loopback aceitas),
    whitelist das 5 rotas oficiais + `redirect: "error"` capturado do fetch simulado,
    validadores profundos (12 variações inválidas do fixture, UMA resposta por campo)
    e coerência da disponibilidade (9 casos inválidos + slots válidos).
  - `src/services/agenda/httpAgendaApi.ts` — (2) `createAgendamento` rejeita payload sem
    `idempotencyKey` válida ANTES de qualquer requisição (`AGENDA_API_MISSING_IDEMPOTENCY_MESSAGE`;
    nem token é lido, nem fetch disparado — o contrato AGENDA_BACKEND_V1 exige chave sempre);
    (3) `withIdempotencyKey` conservada por intenção (nunca regenera chave já presente);
    (4) `isValidBaseUrl` exige HTTPS absoluto — HTTP aceito SOMENTE em laboratório loopback
    (`localhost`, `127.0.0.0/8`, `::1`), sem credenciais, query, hash e com porta 0–65535;
    (5) `request` restrito às CINCO ROTAS OFICIAIS (whitelist método+caminho exatos;
    query só no GET de listagem) na MESMA origem da baseUrl, com `redirect: 'error'`
    enviado ao fetch; JWT só é obtido/enviado DEPOIS da validação de rota e origem.
  - `src/services/agenda/validators.ts` — (6) validadores profundos: IDs exigidos como UUID
    (formato canônico 8-4-4-4-12), datas validadas como ISO `YYYY-MM-DD` REAL (rejeita
    `2026-02-30`), horários `HH:MM` 00–23/00–59, `service` e `status` contra os enums do
    contrato, duração inteira > 0 (rejeita fracionada/negativa/zero) e preço ≥ 0;
    (7) `getDisponibilidade` valida a COERÊNCIA da resposta com o payload solicitado:
    `staffId`, `unitId` e `date` iguais aos enviados, todo slot dentro da janela
    `opensAt`–`closesAt` (com a duração solicitada), sem sobreposição de slots e com
    campos coerentes por slot — divergência → falha fechada
    (`AGENDA_API_COHERENCE_MESSAGE`).
- **Testes do harness**: 21 casos (7 base do CICLO 007 + 8 do CICLO 009 + 6 novos do
  CICLO 010). Comando (a partir da raiz do projeto):

  ```
  npx tsx src/services/agenda/__tests__/run-agenda-tests.ts
  ```

- **O que foi executado neste ciclo (resultados REAIS deste ambiente)**: pipeline de QA
  do painel — lint (oxlint) **0 erros / 0 avisos**, typecheck (`tsc`) limpo e build de
  produção (`vite build`) limpo, na rodada final. Nenhuma regra de lint silenciada.
  Commit: SHA registrado abaixo (v0.0.72).
- **O que NÃO pôde ser executado neste ambiente**: o harness NÃO foi executado aqui
  (painel sem shell/`tsx` — os 21 casos rodam só com `npx tsx` na máquina do Marcos ou em
  CI). Resultado honesto: **"NÃO EXECUTADO NESTE AMBIENTE"** — não há afirmação de
  "21/21 aprovados" sem execução real (ponto 13 da reauditoria). Os registros antigos
  ("8/8" do v0.0.70, "15/15" implícito do v0.0.71) permanecem sem valor de prova.
- **Pendências deste ciclo**: executar o harness no ambiente do Marcos/CI e registrar o
  resultado real dos 21 casos; validação cruzada dos validadores (UUID, data real,
  coerência de disponibilidade) contra o `AGENDA_BACKEND_V1.md` do ChatGPT; conectar as
  telas ao adapter real somente após homologação autorizada por Marcos, com
  `VITE_AGENDA_API_BASE_URL` definida.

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
