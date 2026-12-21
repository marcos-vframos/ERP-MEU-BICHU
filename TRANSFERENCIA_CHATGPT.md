# TRANSFERENCIA_CHATGPT.md — Transferência integral do desenvolvimento ao ChatGPT

**CICLO 015** — último ciclo do ERP Meu Bichu 2.0 conduzido pelo Skip. A partir deste
documento, o **ChatGPT assume integralmente o desenvolvimento** do repositório
`marcos-vframos/ERP-MEU-BICHU` (front, serviços, backend e o que mais for necessário),
sob direção de **Marcos (Proprietário)**.

| Item                       | Valor                                                                                                           |
| -------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Versão desta transferência | **v0.0.79**                                                                                                     |
| Base recebida              | v0.0.78, commit `c2d8e15`, QA verde                                                                             |
| Branch de trabalho do Skip | sequência principal do Skip (equivalente a `dev/skip`; o PR é feito pelo Marcos)                                |
| Endereço de homologação    | `https://revisao-do-projeto-e63c1.goskip.app` (preview: `https://revisao-do-projeto-e63c1--preview.goskip.app`) |
| API de agenda (real)       | `https://eddsdxfoassauccpzbie.supabase.co/functions/v1/erp-agenda` (backend do ChatGPT)                         |

O hash exato do commit que contém esta transferência é o do commit v0.0.79 (gerado no
momento do commit; a base recebida está registrada acima).

---

## 1. Arquitetura geral

- **Stack:** React + Vite + TypeScript + Tailwind, com o kit **shadcn/ui** completo em
  `src/components/ui/` (usar os primitivos; não recriar widgets na mão).
- **Estado global do ERP:** `src/contexts/AppStateContext.tsx` (empresas, unidades,
  sessão/credenciais, agenda, tutores/pets, prontuário, financeiro, RH, acessos).
  Contexts por domínio: `RetailStateContext` (varejo pet), `PurchaseStateContext`,
  `ContractStateContext`, `CrmStateContext`, `LoyaltyStateContext`,
  `OnlineBookingStateContext`, `RhStateContext`, `ConsultationReminderContext`,
  `VaccineReminderContext`, `ThemeContext`.
- **Agenda / API v1:** `src/services/agenda/` —
  - `types.ts`: contrato tipado `AgendaApiV1` (agendamento, disponibilidade, conflito,
    resultado); método lógico derivado da rota (`request` aceita só rota + body);
  - `httpAgendaApi.ts`: adapter HTTP real (`HttpAgendaApiV1`) — whitelist das 5 rotas
    oficiais, bloqueio de origem estrangeira e redirect, JWT via `getSessionToken`,
    idempotência por intenção (`withIdempotencyKey`), validação de conteúdo POR MÉTODO;
  - `validators.ts`: validação profunda das respostas (UUID v7 case-insensitive, datas
    reais, enums do domínio, coerência da grade de disponibilidade com a solicitação);
  - `agendaApi.ts`: adapter local/demo (`buildLocalAgendaAdapter`) com detecção real de
    conflito;
  - `agendaMode.tsx`: `AgendaModeProvider`/`useAgendaMode` — modo **DEMO** ou
    **HOMOLOGAÇÃO**, persistido por usuário; homologação exige sessão Supabase real
    (`supabase.auth.getSession()`); **sem fallback silencioso demo↔real**;
  - `homologCatalog.ts`: catálogo de cadastro para o formulário em homologação
    (tutores/pets/profissionais/serviços consultados com RLS real);
  - `__tests__/httpAgendaApi.harness.ts`: harness com 26 casos (fetch mockado) +
    `run-agenda-tests.ts` (runner: `npx tsx src/services/agenda/__tests__/run-agenda-tests.ts`).
- **Segmentação por segmento de negócio:** `src/lib/segmentServices.ts` (serviços e seções
  por segmento) + `src/components/pet/PetSegmentSections.tsx` (seções do cadastro de pets);
  matriz em `src/data/demoData.ts` (`SEGMENT_MATRIX`); petshop não tem serviços de grade.
- **Varejo pet multi-loja:** flag `retailMultiStore` no `BusinessCompany`; dados demo em
  `src/data/retailData.ts`.
- **Temas:** Editorial Ice (claro) e Carbon Grid (escuro) — `src/contexts/ThemeContext.tsx`;
  dark mode por atributo `class` com `color-scheme` nativo.
- **Acessos por perfil:** balcão, profissional de saúde (área enxuta), financeiro (login
  dedicado com senha própria) e gerente — `src/lib/accessControl.ts`; menu = união dos
  itens permitidos pela credencial (`src/lib/navCatalog.ts` + `Index.tsx`); módulos
  liga/desliga por empresa em `src/lib/companyModules.ts`.
- **Documentos do projeto:** `src/docs/` (entrar no snapshot de exportação — ver
  `src/lib/sourceSnapshot.ts`).

## 2. Módulos e telas existentes (estado)

- **Núcleo clínico:** Dashboard, Agenda (com modo DEMO/HOMOLOGAÇÃO), Tutores & Pets,
  Atendimento, Atendimento Clínico, Prontuário Clínico, Internação, Equipe.
- **Balcão:** agenda, marcação online (`AgendamentoOnlineView`, PIX simulado), histórico,
  estoque, comercial.
- **Financeiro:** lançamentos, comissões (sem PDF — pendência).
- **Varejo pet (petshop):** dashboard, catálogo, PDV (PIX simulado), pedidos, promoções,
  transferências entre lojas.
- **Gestão:** BI, RH, Contratos, CRM, Fidelidade, Compras, Configurações (inclui editor de
  modelo de documentos e download do código-fonte), Gestão de Acessos, Meu Bichu (escopo
  por conector: ERP → visitas; profissional de saúde → exames e documentos).
- **Profissional:** área própria (`src/pages/professional/`) com agenda/documentos clínicos
  e impressão de documentos.

## 3. O que funciona DE VERDADE x DEMONSTRAÇÃO x INCOMPLETO

**Funciona de verdade (validado contra a base real de homologação):**

- **Agenda em modo HOMOLOGAÇÃO**, conectada ao backend real do ChatGPT
  (`https://eddsdxfoassauccpzbie.supabase.co/functions/v1/erp-agenda`):
  - as 5 rotas oficiais (listar, criar, status, disponibilidade, conflitos) sobre o prefixo
    acima, com whitelist — rota fora da lista é bloqueada sem fetch;
  - autenticação JWT Supabase real: sessão expirada/ausente bloqueia a chamada; **logout
    reseta o modo para DEMO**;
  - disponibilidade validada por coerência com a solicitação (grade completa, alinhada a
    `opensAt`, duração exata);
  - **conflito 409 exibido como erro real**, sem fallback silencioso para demo;
  - idempotência por intenção: chave preservada nos retries (`withIdempotencyKey`), chave
    vazia/só de espaços rejeitada antes de token/fetch;
  - persistência: após criar, a listagem vem do backend (sobrevive à recarga no modo
    homologação);
  - blocos de 120 min ocupam 2 slots verticais contínuos na grade (`AgendaWeekGrid`).
  - **Ressalva de validação:** a homologação final do fluxo ponta a ponta (com usuário real
    e origens liberadas) é do Marcos/ChatGPT — o Skip validou contrato, adapter e erros,
    não operou a agenda com conta real de produção.

**É DEMONSTRAÇÃO (dados demo em memória, declarados como tal na UI):** comercial, compras,
estoque, financeiro, colaboradores/RH, analytics/BI, Control, CRM, contratos, fidelidade,
internação, marcação online e PIX do PDV, comunicação ERP→Meu Bichu (despacho simulado),
análise de exames (regrada por faixas de referência, não é IA — decisão de produto).

**INCOMPLETO:** login real de ponta a ponta no app (credenciais demo no bundle; a sessão
Supabase usada pela agenda em homologação é real), persistência geral do ERP (só a agenda
em homologação persiste), telas de lembretes (regras prontas sem UI), PDF no financeiro,
gráfico de peso no prontuário, alerta de vacinas vencidas no dashboard.

## 4. Bugs conhecidos, pendências e limitações técnicas

- **Harness da agenda NÃO EXECUTADO no ambiente Skip** (sem shell para `npx tsx`): os 26
  casos estão escritos e compilando, mas **nunca foram declarados aprovados sem execução**.
  Rodar: `npx tsx src/services/agenda/__tests__/run-agenda-tests.ts` (ver seção 7).
- **`package.json` protegido** (sem script `test:agenda`): o runner é o comando `npx tsx`
  acima, a partir da raiz do projeto.
- **Painel do profissional:** existe `src/pages/ProfessionalPanelView.tsx` (antigo, órfão) e
  `src/pages/professional/ProfessionalPanelView.tsx` (em uso) — limpeza futura; erros de
  tipo saíram de nomes de campo divergentes (`ClinicalNote.body`, `ClinicalVaccine.appliedAt`,
  `ClinicalExam.title/resultsSummary`, `AppointmentRecord.historyLog`).
- **Lembretes de consulta:** regras prontas em `src/lib/consultationReminders.ts` com
  contexto (`ConsultationReminderContext`) e tela (`ConsultationReminderView`), porém **sem
  item de menu/nav** (não chega ao usuário); o mesmo vale para vacinas
  (`VaccineReminderView`). Falta integrar ao `navCatalog.ts`/`Index.tsx`.
- **PDF no Financeiro:** ausente (pendência do produto).
- **Gráfico de peso no prontuário:** ausente.
- **Alerta de vacinas vencidas no dashboard:** ausente.
- **Dados em memória:** todo o ERP (exceto agenda em homologação e preferências de tema)
  vive em memória — recarregar perde dados; dependência: banco conectado (Fases 01/02).
- **Credenciais demo no frontend** (`src/data/credentialData.ts`): nenhuma senha real deve
  ser usada até backend de autenticação na tela de login.
- **Reagendamento sem validação de conflito** no adapter local/demo
  (`AppStateContext.updateAppointmentStatus`, ação `reschedule`) — o adapter HTTP valida
  409 no backend; o demo não checa sobreposição no reagendamento.
- **Assinaturas digitais** declarativas (sem ICP-Brasil) — bloqueado por dependência externa.

## 5. Variáveis de ambiente necessárias (NENHUM segredo/valor aqui)

| Variável                     | Onde          | Para quê                                                                                                                                                                             |
| ---------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `VITE_AGENDA_API_BASE_URL`   | frontend      | Base URL da API de agenda (homologação real): `https://eddsdxfoassauccpzbie.supabase.co/functions/v1/erp-agenda` — definida via configuração da plataforma (nunca `.env` versionado) |
| `ERP_AGENDA_ALLOWED_ORIGINS` | edge function | Origens CORS liberadas no backend da agenda: `https://revisao-do-projeto-e63c1--preview.goskip.app` e `https://revisao-do-projeto-e63c1.goskip.app`                                  |
| credenciais Supabase         | plataforma    | Cliente `src/lib/supabase/client.ts` (valores ficam na configuração da plataforma — não documentar nem versionar)                                                                    |

Regra: segredos vivem apenas na configuração da plataforma (`set_env`/Deno.env), nunca em
`.env`, nunca em docs, nunca no bundle.

## 6. Como rodar QA e o harness localmente

```bash
# QA completo (lint oxlint do lockfile + typecheck + build de produção)
npm run lint           # oxlint src — 0 erros e 0 avisos obrigatórios
npx tsc --noEmit       # typecheck (o package.json não tem script "typecheck")
npm run build          # vite build (produção)

# Harness da agenda (26 casos) — requer tsx disponível via npx
npx tsx src/services/agenda/__tests__/run-agenda-tests.ts
```

Critério de commit (regra do `AGENTS.md`): **QA verde antes de todo commit** — lint sem
nenhum aviso, typecheck e build limpos. Sem silenciar regras de lint e sem excluir arquivos
da análise.

## 7. Regras de coexistência (do `AGENTS.md`, continuam valendo)

1. **GitHub é a fonte oficial** — não cópias locais nem versões em chat.
2. **Verificar o código mais recente antes de alterar** — nunca trabalhar sobre cópia antiga.
3. **Não sobrescrever o trabalho da outra IA** — mudanças cirúrgicas, só o que a tarefa pede.
4. **Em conflito, interromper e perguntar ao Marcos (Proprietário)** antes de prosseguir.
5. **Migrações versionadas com RLS** para qualquer mudança de banco — nunca schema "na mão".
6. **Nunca publicar/alterar produção sem validação** — sem deploy/commit no `main` sem QA
   verde e validação do resultado.
7. **Não declarar como concluído o que é demonstração** — sinalização honesta na UI e nos
   docs (regra do documento mestre, seção 2 do `AGENTS.md`).

Com a transferência, a divisão "ChatGPT = backend / Skip = interface" **deixa de valer**:
o ChatGPT responde pelo desenvolvimento integral, e as regras acima seguem obrigatórias.
