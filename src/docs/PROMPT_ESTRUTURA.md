# PROMPT_ESTRUTURA.md — Prompt de contexto do sistema

> Este arquivo é um **prompt autocontido**: copie o bloco abaixo INTEIRO, cole no ChatGPT
> (ou outro LLM) junto com o pedido de modificação. Ele faz o modelo entender exatamente
> a estrutura deste sistema antes de sugerir ou escrever código.

---

Você irá trabalhar neste código. Antes de sugerir ou escrever QUALQUER modificação, leia
este documento até o fim: ele descreve a estrutura exata do projeto, os nomes reais de
arquivos, tipos e funções, e as regras que você deve seguir ao evoluir o código.

## 1. IDENTIDADE DO SISTEMA

Painel web integrado de gestão para o universo pet, com a **clínica veterinária como núcleo
principal** e o **varejo pet** (pet shop / casa de ração de bairro e shopping pet multi-loja)
como módulo complementar. É a fusão de um ERP multi-segmento (ERP "WORK") com o aplicativo do
tutor ("Meu Bichu Pro") em um único painel.

**Não há backend nem banco de dados**: todos os dados são de demonstração, mantidos em
memória via React Context. Ao recarregar a página, tudo volta ao estado inicial de
demonstração. A comunicação ERP→Meu Bichu é uma camada de despacho SIMULADA (fila de eventos
com botão "Simular entrega" — não há envio real). A análise de exames é REGRADA (faixas de
referência por espécie), não IA.

## 2. STACK E ORGANIZAÇÃO

Stack: **React 19 + Vite + TypeScript + Tailwind CSS + shadcn/ui (kit completo, Radix)**,
SPA com React Router (rota única em `/`), ícones lucide-react. Sem banco; estado global em
Contexts.

Mapa de pastas (todos os caminhos abaixo existem e são os nomes reais):

- `src/types/` — tipos do domínio.
  - `petErp.ts` é o arquivo central (BusinessCompany, BusinessUnit, DemoProfile,
    PetRecord, ClinicalNote, ClinicalVaccine, ClinicalExam, AppointmentRecord, etc.).
    **Ele também define `MEU_BICHU_SCOPES_BY_CONNECTOR` e `MEU_BICHU_CONNECTOR_LABELS`**
    (não os coloque em `clinicalRules.ts`, que apenas reexporta labels/scopes de eventos).
  - `contract.ts` (contratos, cobranças, check-ins, campanhas CRM), `finance.ts`
    (FinanceEntry, comissões, métodos de pagamento), `hr.ts` (turnos, ponto, banco de horas),
    `purchase.ts` (fornecedores, pedidos de compra, curva ABC).
- `src/data/` — massa de dados de demonstração, **em memória**.
  - `demoData.ts` (SEGMENT_MATRIX, empresas, unidades, perfis, tutores, pets, vacinas,
    exames, notas, anamneses, agendamentos), `retailData.ts` (lojas, produtos, vendas,
    transferências, encomendas, promoções — incl. `comp_shopping` com 3 lojas),
    `hrData.ts` (ponto, escalas), `financeData.ts`, `purchaseData.ts`, `contractData.ts`,
    `clinicExtras.ts` (estoque, equipe, documentos clínicos, tratamentos, eventos Meu Bichu),
    `credentialData.ts` (DEMO_INDIVIDUAL_CREDENTIALS).
- `src/contexts/` — estado global.
  - `AppStateContext.tsx` é o NÚCLEO (≈2.000 linhas): empresa/unidade ativas, sessão
    (perfil demo ou credencial individual), módulos por empresa (`hasModule`,
    `toggleCompanyModule`), escopo de unidades da sessão, agenda, prontuário, estoque,
    financeiro, Meu Bichu (`dispatchMeuBichuEvent`), temas. Os demais contexts o envolvem
    ou consomem.
  - `RetailStateContext.tsx` (varejo pet: PDV, estoque por loja, transferências,
    encomendas, promoções), `ContractStateContext.tsx` (contratos + cobranças automáticas +
    check-ins), `RhStateContext.tsx` (RH), `PurchaseStateContext.tsx` (compras),
    `CrmStateContext.tsx` (campanhas calculadas dos dados), `ThemeContext.tsx`
    (temas Editorial Ice / Carbon Grid, persiste em localStorage).
- `src/lib/` — regras puras (sem JSX).
  - `accessControl.ts`: perfis de demonstração (`ACCESS_ACCOUNTS`, `AccessAccount`), contas
    balcão (`BALCAO_VIEWS`), login financeiro dedicado (`FINANCE_ACCOUNT`), área do gerente
    (`MANAGER_ACCESS_VIEW`), perfis gerenciáveis (`MANAGEABLE_PROFILE_IDS`),
    `buildGeneratedProfile`, `slugifyUsername`, **`ACCUMULABLE_PROFILES`** (perfis
    acumuláveis em checkbox, ids `prof_reception`, `prof_vet`, `prof_bather`, `prof_groomer`,
    `fin_marcos`, `prof_manager`), **`PROFILE_MENU_VIEWS`** (mapa perfil → áreas do menu),
    **`credentialMenuViews`** (UNIÃO das áreas de vários perfis) e
    **`sessionAllowedUnitIds`** (null = sem restrição de unidades).
  - `segmentServices.ts`: matriz de segmentos — `getServicesForSegments`,
    `getPetSectionsForSegments`, `SEGMENT_SERVICES`, `SEGMENT_PET_SECTIONS`.
  - `companyModules.ts`: `COMPANY_MODULES`, `COMPANY_MODULE_IDS`, `defaultModulesForCompany`,
    `modulesEnabled`.
  - `biCalculations.ts`: ocupação por duração real, ticket médio por unidade/empresa, mix de
    serviços — tudo CALCULADO dos dados.
  - `clinicalRules.ts`: faixas de referência de exames por espécie (canino/felino),
    `parseExamValues`, `analyzeExamValues`, `buildExamAnalysis`, `computeNextSessionDate`,
    `MEU_BICHU_AREAS`, `dispatchMeuBichuEvent`.
  - `navCatalog.ts`: **`NAV_CATALOG`** (catálogo de itens de navegação com `navItemById`) e
    `navItemById`.
  - `sourceSnapshot.ts`: exportador de código (zip/markdown via `import.meta.glob`).
  - `utils.ts` (cn), `biCalculations.ts` (BI).
- `src/pages/` — telas. **`Index.tsx` é o roteador interno**: monta o menu (união de perfis
  para sessão individual, filtrado por módulos ativos em `gatedNavItems`) e o switch de
  render por `view`. Telas: `DashboardView` (Área de Trabalho), `AgendaView` (grade semanal),
  `AtendimentoView` (fila/triagem/consulta/internação), `AtendimentoClinicoView`,
  `TutoresPetsView`, `ProntuarioClinicoView`, `InternacaoView`, `EstoqueView`, `EquipeView`,
  `MeuBichuView`, `ComercialView` (PDV demo), `PetShopPdvView`, `PetShopCatalogView`,
  `PetShopDashboardView`, `PetShopOrdersView`, `PetShopPromotionsView`, `PetShopTransfersView`
  (varejo), `FinanceiroView`, `ComprasView`, `ContratosView`, `CrmView`, `BiView`, `RhView`,
  `GestaoAcessosView`, `ConfiguracoesView`,
  `professional/ProfessionalAreaView.tsx` (área enxuta do profissional).
- `src/components/` — `CompanySwitcher.tsx` (seletor de empresa/unidade, respeita o escopo da
  sessão), `Layout.tsx` (shell + NavItem), `LoginModal.tsx`, `agenda/AgendaWeekGrid.tsx`
  (grade semanal), `pet/PetSegmentSections.tsx` (seções reativas do cadastro por segmento),
  `professional/PrintClinicalDocument.tsx` e `PrintDocument.tsx` (impressão),
  `settings/DocumentTemplateEditor.tsx` (modelo de documento editável).
- `src/docs/` — `README.md`, `PROMPT_MODIFICACOES.md` e este arquivo, todos baixados junto
  com o código-fonte em Configurações → Exportação do Projeto.

## 3. MODELO DE ACESSOS (essencial)

- **Login unificado** no `LoginModal`: perfis de demonstração fixos (`ACCESS_ACCOUNTS`:
  administrador, veterinário com CRMV, recepcionista, groomer, gerente) + **credenciais
  individuais** geradas pelo gerente (pessoa da equipe + perfis acumuláveis em checkbox,
  via `buildGeneratedProfile`). A credencial individual guarda `personId`, `personName`,
  `profileIds[]` e `active`.
- **O menu da sessão individual é a UNIÃO das áreas dos perfis**: `credentialMenuViews(
profileIds)` em `src/lib/accessControl.ts`, consumido no `Index.tsx` — nunca o menu
  "do perfil mais amplo", é a união literal.
- **Revogar acesso** bloqueia o próximo login (login só aceita `active: true`) e encerra a
  sessão que estiver aberta com aquela credencial.
- **Financeiro tem login dedicado** com senha própria (`FINANCE_ACCOUNT`).
- **Área do Gerente** (`GestaoAcessosView`, `MANAGER_ACCESS_VIEW`): lista acessos gerados,
  gera novo (nome de usuário via `slugifyUsername`), revoga. Em **filiais**, o
  administrador da empresa é quem libera/revoga o acesso do gerente.
- **Restrição de unidades**: `sessionAllowedUnitIds` (`src/lib/accessControl.ts`) define as
  empresas/unidades que a sessão individual pode ver. `null` = sem restrição (comportamento
  seguro). O `CompanySwitcher` só mostra unidades do escopo, e o login nunca cai em unidade
  fora do escopo.
- Atos privativos médicos (prescrever, aplicar vacina, assinar laudo) exigem credencial com
  CRMV.

## 4. MATRIZ DE SEGMENTOS E MÓDULOS

- Cada empresa (`BusinessCompany`) tem segmento(s): `clinica`, `petshop`, `banho`, `creche`,
  `hotel`, `passeios` — declarados em `activeSegments` com `toggleSegment` no
  AppStateContext; uma empresa pode manter vários ativos.
- **O segmento define**: serviços da agenda (`getServicesForSegments`) e seções do cadastro
  de pet/tutor (`getPetSectionsForSegments`), renderizadas por
  `src/components/pet/PetSegmentSections.tsx`. O petshop não define serviços de grade
  própria — a grade vem da união dos demais segmentos ativos cruzada com os serviços da
  empresa.
- **Módulos ligam/desligam por empresa** (`src/lib/companyModules.ts` +
  `hasModule`/`toggleCompanyModule` no AppStateContext, card de toggles nas
  Configurações). **O menu é filtrado pelos módulos ativos** (`gatedNavItems` no
  `Index.tsx`) e **rota direta de módulo desligado cai na Área de Trabalho**. Módulo
  desligado esconde o item do menu de TODOS os perfis.
- **Varejo pet** (`src/contexts/RetailStateContext.tsx` + `src/data/retailData.ts`):
  multi-loja via flag `retailMultiStore` no `BusinessCompany` (`comp_shopping` tem 3 lojas,
  `comp_bairro` é loja única). O PDV baixa estoque da loja; transferências movem estoque
  entre lojas; ração é vendida sob medida (kg × preço/kg); há encomendas e promoções.

## 5. FLUXOS CLÍNICOS E DE NEGÓCIO

- **Agenda em grade semanal** (7 dias × 08:00–21:00) com **colunas por profissional**. O
  bloco de agendamento ocupa os **SLOTS DE HORÁRIO da sua duração** (rowSpan VERTICAL na
  grade — nunca colunas/dias ao lado). Conflito detectado por profissional + duração. Grade
  em `src/components/agenda/AgendaWeekGrid.tsx`, tela `AgendaView`.
- **Painel de atendimento** (`AtendimentoView`): fila → triagem → consulta → internação.
  `AtendimentoClinicoView` abre direto o prontuário do pet.
- **Prontuário por pet** (`ProntuarioClinicoView`) com credencial: anamnese, peso/BCS,
  vacinas, prescrições de medicamento e tratamento (com baixa de estoque), exames com
  análise regrada, devolutiva ao tutor e impressão de receita.
- **Documentos clínicos** com campos específicos por tipo (raio-x, laudo, encaminhamento,
  receita, exame, outro), **assinatura digital com CRMV**, impressão e **modelo editável
  por empresa** (logo por URL, cabeçalho, rodapé, margens — `DocumentTemplateEditor`).
- **Financeiro real** (`FinanceiroView` + `FinanceEntry` em `src/types/finance.ts`):
  lançamento automático de receita na venda do PDV e na alta clínica (via
  `addFinanceEntry` com origem e `originId` referenciando a cobrança/check-in/venda);
  baixa e estorno movem o caixa; comissões por profissional.
- **Compras** (`ComprasView`, `PurchaseStateContext`): sugestão de recompra → pedido
  (rascunho → enviado → recebido, com entrada REAL em estoque) → fornecedores → curva ABC
  (`classifyAbc`).
- **Contratos** (`ContratosView`, `ContractStateContext`): assinatura digital, cobrança
  mensal IDEMPOTENTE (por contrato+competência), check-ins de hotel/creche gerando receita
  no financeiro.
- **CRM** (`CrmView`, `CrmStateContext`): campanhas CALCULADAS dos dados — vacina vencendo,
  recompra de ração, tutor inativo, aniversário — mais respostas de satisfação. Marcar
  contato feito é idempotente (chave `campanha:petId(:vacId)`).
- **BI** (`BiView` + `src/lib/biCalculations.ts`): ocupação por profissional pela duração
  real, ticket médio por unidade e por empresa, mix de serviços — números CALCULADOS, nada
  hardcoded.
- **RH** (`RhView`, `RhStateContext` + `src/data/hrData.ts`): ponto, escalas, banco de horas.

## 6. INTEGRAÇÃO MEU BICHU (SIMULADA)

Cada ação clínica relevante (vacina aplicada, medicamento prescrito, tratamento prescrito,
consulta concluída, peso registrado, exame lançado, lembrete de retorno) gera um evento via
`dispatchMeuBichuEvent`/`makeMeuBichuEvent` (`src/lib/clinicalRules.ts`), endereçado por
**ESCOPO DE CONECTOR** (`MEU_BICHU_SCOPES_BY_CONNECTOR` em `src/types/petErp.ts`):
o ERP do tutor vê **visitas e procedimentos**; o **profissional de saúde** vê **exames e
documentos**. A tela `MeuBichuView` tem seletor de conector, filtros e o botão **"Simular
entrega"**. A camada de despacho é SIMULADA: sem backend, sem envio real. A análise de
exames é REGRADA (faixas de referência por espécie em `clinicalRules.ts`), **não IA**.

## 7. REGRAS PARA MODIFICAR (o coração deste prompt)

1. **Não reescrever o que existe** — evoluir de forma ADITIVA. Preservar os fluxos clínicos
   e de varejo existentes (agenda com rowSpan por duração, baixa de estoque, financeiro
   automático, cobrança idempotente de contrato, eventos Meu Bichu).
2. **Novos dados** vão em `src/data/` com massa demo coerente (novos arrays exportados +
   importados pelo context responsável). **Novos tipos** em `src/types/`.
3. **Estado compartilhado novo** ganha um contexto próprio (padrão
   `XStateProvider` + `useXState`, envolvendo ou dentro do AppStateProvider) ou entra no
   `AppStateContext` se pertencer ao núcleo.
4. **Toda tela nova** precisa dos três passos: item no `NAV_CATALOG` (`src/lib/navCatalog.ts`)
   - caso de render no switch do `Index.tsx` + item condicionado por perfil/módulo
     (adicione o `view` em `PROFILE_MENU_VIEWS` e, se aplicável, ao módulo em
     `COMPANY_MODULES`). Rota de módulo desligado deve cair na Área de Trabalho.
5. **Números de painéis calculam dos dados existentes** (nunca hardcoded): segue o padrão de
   `src/lib/biCalculations.ts` — funções puras que recebem os dados demo e devolvem métricas.
6. **Idempotência em ações repetidas**: cobrança mensal de contrato por chave
   contrato+competência, marcação de contato CRM por `campanha:petId(:vacId)`, toggle
   idempotente, cobrança de check-in única. Se uma ação pode ser clicada duas vezes, ela
   NÃO pode gerar dois lançamentos.
7. **Nomes de campos seguem os tipos reais** de `src/types/petErp.ts` — não invente campos:
   `ClinicalNote.body` (não "content"), `ClinicalVaccine.appliedAt`/`name`,
   `ClinicalExam.title`/`resultsSummary`, `AppointmentRecord.historyLog` (NÃO existe campo
   `procedures` dedicado em agendamento).
8. **Exportação de código** (Configurações → Exportação do Projeto, `src/lib/sourceSnapshot.ts`)
   baixa `src/docs/` + snapshot da raiz via `import.meta.glob` com whitelist — deve continuar
   funcionando SEM imports `?raw` hardcoded. Novos docs de `src/docs/` entram sozinhos no zip.
9. **QA obrigatório antes de commitar**: lint (oxlint) + typecheck (tsc) + build. A versão do
   projeto incrementa a cada commit.
10. **UI**: use os primitivos shadcn/ui já instalados (`src/components/ui/`) e `cn` de
    `src/lib/utils.ts`; seções full-height com `min-h-dvh`/`h-dvh`; textos do usuário do
    sistema nunca em `dangerouslySetInnerHTML`.

## 8. LIMITES CONHECIDOS

- Sem backend/banco: **os dados somem ao recarregar** a página (somente o tema persiste em
  localStorage).
- **Sem envio real**: WhatsApp, e-mail, pagamento online e NFS-e são simulados ou planejados.
- Impressão via diálogo do navegador (`window.print`); logo do modelo de documento por URL.
- Análise de exames por regras fixas — não chame isso de IA.

## Como usar

Cole este prompt INTEIRO na conversa e, em seguida, escreva o pedido da modificação
(ex.: "adicione uma tela X que faz Y"). O modelo já conhecerá a estrutura e as regras.

**Aviso**: este documento é um snapshot do estado atual do projeto (v0.0.31). Quando a
estrutura mudar significativamente (nova pasta central, novo fluxo, novo modelo de acessos),
regenere-o para não enganar o LLM.

---
