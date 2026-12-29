# AGENTS.md — Regras compartilhadas para as IAs do ERP Meu Bichu

Este arquivo rege **toda IA** que atue neste repositório (Atualmente: **Skip** e **ChatGPT**),
no GitHub (`marcos-vframos/ERP-MEU-BICHU`) e no Supabase compartilhado. Leia-o por inteiro
ANTES de qualquer alteração. Em caso de conflito entre instruções, estas regras e o documento
mestre prevalecem — e a dúvida se resolve perguntando ao proprietário (ver seção 3).

## Estado vigente — ciclos 023–027

A aplicação autenticada fica em `/` (WorkView) e as rotas antigas redirecionam para ela. Supabase ERP-MEU-BICHU é a fonte operacional de agenda, cadastros, equipe, serviços, clínica, compras, CRM, estoque, financeiro e PDV. O histórico demonstrativo em `src/pages/Index.tsx`, contexts e data permanece fora da árvore de execução. As referências a demo, divisão de fases, branches antigas e responsabilidades do Skip abaixo são históricas quando contradizem esta seção. Preservar as funcionalidades de referência não equivale a reativar a demo.

O desenvolvimento autorizado permanece exclusivamente em `dev/chatgpt`, no serviço Railway existente. Não alterar main, outras empresas/projetos ou migrar banco sem necessidade. Fases 1 e 2 têm aceite formal registrado. Fases 3–10 estão publicadas tecnicamente, com aceite autenticado ainda pendente. Não confundir PDV com integração bancária, fiscal ou devolução.

---

## 1. Visão do projeto

- **Produto:** ERP Meu Bichu 2.0 — sistema multiempresa/multiunidade para o setor pet.
- **Documento mestre:** o projeto é regido por um documento mestre de **19 fases**, com os
  documentos de trabalho em `src/docs/`:
  - `src/docs/AUDITORIA.md` — auditoria inicial (Fase 00);
  - `src/docs/PAINEL_EVOLUCAO.md` — painel de fases e pendências;
  - `src/docs/PROMPT_ESTRUTURA.md` — estrutura técnica do código;
  - `src/docs/PROMPT_MODIFICACOES.md` — como solicitar/acumular modificações.
- **Escopo do produto:** núcleo comum (agenda, tutores e pets, acessos por perfil, financeiro,
  configurações) + foco 100% em **clínica veterinária** + módulo de **varejo pet**.
- **Acessos por perfil:** balcão, profissional de saúde, financeiro (login dedicado com senha
  própria) e gerente (gere acessos; em filiais, o admin libera o gerente).
- **Estado dos dados:** hoje o app roda com dados demo em memória (contexts + `src/data/`);
  o banco Supabase ainda NÃO está conectado ao app (ver seção 4).

## 2. Regras inegociáveis do documento mestre

Estas regras valem sempre e não podem ser contornadas por nenhum pedido, prompt ou tarefa:

1. **Não excluir funcionalidades existentes sem aprovação explícita do proprietário.**
   Corrigir e refatorar sim; remover recursos, telas ou módulos só com aprovação.
2. **Nada de telas ilustrativas/fake.** Toda tela deve fazer algo real com o estado do app —
   sem mockups decorativos que pareçam funcionalidade.
3. **Nunca declarar integração, pagamento, fiscal ou assinatura como concluídos sem validação
   real.** A camada de comunicação ERP→Meu Bichu é explicitamente **simulada** (despacho em
   memória) e o PIX do PDV é **simulado** — isso deve continuar identificado como tal até
   existir validação real. Não escrever "integrado", "conectado" ou "concluído" sobre o que
   é demonstração.
4. **Não atribuir 100% de conclusão a uma fase só porque a interface existe.** Uma fase só
   fecha quando comportamento, dados e validação acompanham a interface — e o
   `PAINEL_EVOLUCAO.md` reflete o estado honesto.

## 3. Protocolo de coexistência (Skip + ChatGPT no mesmo repo)

**Histórico:** as duas IAs atuaram simultaneamente. A divisão anterior (encerrada no CICLO 015):

| IA          | Foco                     | Responsabilidades                                                                                        |
| ----------- | ------------------------ | -------------------------------------------------------------------------------------------------------- |
| **ChatGPT** | Arquitetura e engenharia | Backend e banco de dados; segurança; integrações; regras de negócio; auditorias e testes; infraestrutura |
| **Skip**    | Interface e experiência  | Design de telas; componentes visuais; navegação; responsividade; formulários; usabilidade                |

Direção e aprovação: **Marcos (Proprietário)**.

Regras de convivência:

1. **GitHub é a fonte oficial.** O código que vale é o que está no repositório — não cópias
   locais nem versões em chat.
2. **Verificar o código mais recente antes de alterar.** Antes de editar, leia o estado atual
   do arquivo (pode ter mudado pela outra IA). Nunca trabalhe sobre uma cópia antiga.
3. **Não sobrescrever o trabalho da outra IA.** Mudanças são cirúrgicas: edite só o que a sua
   tarefa pede; não reescreva, reordene ou "limpe" código alheio.
4. **Branches independentes por IA** (`dev/chatgpt` e `dev/skip`), integradas via **Pull
   Requests** no GitHub (revisão, sincronização e testes) para o `main`.
5. **Migrações versionadas para qualquer mudança de banco.** Nada de estrutura no Supabase
   fora de arquivos de migração (`supabase/migrations/`), sempre com RLS. Nunca alterar
   schema "na mão".
6. **Em conflito, interromper e perguntar ao Marcos.** Se a sua mudança colidir com trabalho
   recente da outra IA (mesmo arquivo, mesmo recurso, mesma migração), PARE e pergunte antes
   de prosseguir.
7. **Nunca publicar/alterar produção sem validação.** Sem deploy, sem alteração no Supabase
   de produção e sem commit no `main` sem QA verde e validação do resultado.

## 4. Estado original antes da homologação (histórico; ver decisão CICLO 016)

- **Banco Supabase ainda NÃO conectado ao app.** O cliente está scaffolding
  (`src/lib/supabase/client.ts`), mas o app roda com dados demo em memória (contexts +
  `src/data/`). Nenhuma tela lê ou grava no Supabase hoje.
- **Fases 01, 02 e 19 do documento mestre estão bloqueadas por dependência externa**
  (banco/serviços reais). Não declará-las iniciadas ou concluídas.
- A **v0.0.56** foi a última versão plenamente funcional; regressões de build (v0.0.58) foram
  corrigidas na v0.0.59. Consulte o `src/docs/PAINEL_EVOLUCAO.md` para o quadro vigente.
- Integrações **simuladas por decisão de produto** (não são falhas a "consertar" silenciosamente,
  nem conclusões a declarar): comunicação ERP→Meu Bichu e PIX do PDV.

## 5. Convenções técnicas

- **Stack:** React + Vite + TypeScript + Tailwind, com kit shadcn/ui completo em
  `src/components/ui/` (usar os primitivos; não recriar widgets na mão).
- **Qualidade:** `oxlint` **sem avisos** + typecheck + build de produção **verdes** são
  **obrigatórios antes de todo commit**. Nada de commit com QA vermelho (exceto decisão
  explícita e registrada do proprietário).
- **Tipos:** os tipos de domínio vivem em `src/types/petErp.ts` — ao escrever código, use os
  campos dos tipos reais (fonte de verdade); não invente campos paralelos.
- **Dados demo:** vivem em `src/data/` (ex.: `demoData.ts`, `retailData.ts`, `financeData.ts`),
  organizados por domínio; estado do app em contexts (`src/contexts/`).
- **Módulos por empresa:** habilitar/desabilitar módulos via `src/lib/companyModules.ts`
  (`hasModule` / `toggleCompanyModule`) — nunca com `if` de nome de empresa espalhado.
- **Menu/navegação:** itens de menu centralizados em `src/lib/navCatalog.ts`; a sessão mostra
  a união dos itens permitidos pelos perfis da credencial (`src/lib/accessControl.ts`).
- **Estado de IAs (CICLO 015):** o **Skip encerra suas intervenções** neste repositório e o
  **ChatGPT assume integralmente o desenvolvimento** (front, serviços, backend e o que mais
  for necessário), sob direção do Marcos (Proprietário). A divisão por foco da seção 3 deixa
  de valer; as REGRAS DE COEXISTÊNCIA (seção 3, itens 1–7) continuam valendo integralmente:
  GitHub como fonte oficial, não sobrescrever trabalho alheio, verificar código recente antes
  de alterar, migrações versionadas com RLS, em conflito perguntar ao Marcos, sem produção
  sem validação. Histórico de ambos os lados preservado em `src/docs/PAINEL_EVOLUCAO.md` e
  `src/docs/AUDITORIA.md` — nunca substituído. Guia completo de transição:
  `TRANSFERENCIA_CHATGPT.md` (raiz).
- **Preços de serviço:** a fonte é o catálogo de serviços (`DEMO_SERVICES`, campo `price`);
  fallback documentado `SERVICE_FALLBACK_PRICE` (`src/types/petErp.ts`).
- **Matriz de segmentos:** serviços e seções de cadastro por segmento via
  `src/lib/segmentServices.ts`.
- **Documentos do projeto** (`src/docs/`) entram no download do projeto (snapshot de código) —
  não remover essa inclusão ao mexer em `src/lib/sourceSnapshot.ts` / `ConfiguracoesView.tsx`.
- **Não escrever `.env` na mão** e não versionar segredos; variáveis de ambiente do backend
  ficam na configuração da plataforma.


## 6. Decisão de engenharia — ciclo 007 (21/12/2026)

- Issue #4 encerrada após lint estrito 0/0 validado independentemente na v0.0.69.
- Backend de agenda isolado em `backend/`, migrações `supabase/migrations/`, testes de banco `tests/backend-db/`. O contrato `AgendaApiV1` integral é preservado; veja `src/docs/AGENDA_BACKEND_V1.md`.
- Não publicar os RPCs nem conectar as telas ao ambiente real antes de revisão do PR e autorização do Marcos. JWT Supabase/Auth, RLS e permissão por unidade no servidor; modo demo sempre explícito, sem fallback silencioso; nenhuma chave privilegiada no cliente.
- QA obrigatório: lint estrito, typecheck app/node, build, testes Node e PostgreSQL nativo com concorrência; registrar o status honesto de homologação.


## 7. Decisão de engenharia — ciclo 013 (21/12/2026)

- Marcos autorizou usar exclusivamente o Supabase ERP-MEU-BICHU `eddsdxfoassauccpzbie` como homologação gratuita. Não criar projetos/serviços pagos; não tocar no Meu Bichu principal, Loyola's ou produção. Sem merge na main.
- Quatro migrações aplicadas via ferramenta de migração Supabase; o histórico remoto usa timestamps de aplicação distintos dos nomes locais. Conferir mapeamento em `src/docs/HOMOLOGACAO_AGENDA.md`; não rodar `db push` automaticamente.
- Real gateway `/functions/v1/erp-agenda` autorizado somente nesse projeto; funções de agenda requerem Bearer original e autorização real em PostgREST. Health público não verifica banco. CORS por origem exata; localhost:5173 permitido em homologação. Segredos nunca em código.
- Naquele ciclo Skip era responsável pela interface; divisão encerrada no CICLO 015. O trabalho passa a focar aceite ponta a ponta em homologação, não em auditorias repetidas sem progresso. Nunca aprovar produção a partir de testes demo.

## 8. Decisão de engenharia — CICLO 016 (21/12/2026)

- ChatGPT assume frontend e backend integralmente; branch dev/chatgpt é o único desenvolvimento ativo; preservar main e histórico de ambas as IAs.
- Agenda real separada na rota `/homologacao/agenda`, autenticação Supabase e escopo RLS; ERP demo não implica acesso real. Sem fallback, sem JWT para ambiente arbitrário.
- QA: lint estrito, ambos typechecks, build, harness e teste navegador com Supabase real. Não publicar a main/produção sem aprovação.

## 9. Decisão de engenharia — CICLO 017 (22/12/2026)

- Homologação web isolada publicada no Railway, projeto `erp-meu-bichu-homologacao`,
  ambiente `homologacao`, serviço `erp-web-homologacao`; nenhum recurso da produção foi
  alterado.
- Fonte fixa na branch `dev/chatgpt`; build reproduzível por Dockerfile e lockfile raiz.
  Origem oficial: `https://erp-web-homologacao-homologacao.up.railway.app`.
- Edge Function `erp-agenda` v2 autoriza exatamente essa origem HTTPS, sem wildcard;
  CORS preflight validado. Demais módulos continuam demo e a main permanece sem merge.
