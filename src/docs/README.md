# Painel Integrado de Gestão Pet — ERP WORK + Meu Bichu Pro

Sistema web (React + Vite + TypeScript + Tailwind + shadcn/ui) que funde o ERP multi-segmento
"WORK" com o aplicativo do tutor "Meu Bichu Pro" em um único painel de gestão para negócios pet.
**Não há banco de dados conectado**: todos os dados são de demonstração, carregados em memória a
cada sessão — nada persiste entre recargas (exceto a preferência de tema, em `localStorage`).

> Esta é a cópia empacotada do README (embutida no download de código via
> Configurações → Exportação do Projeto). A cópia canônica fica na raiz do projeto.

## Stack

- React 19 + Vite + TypeScript
- Tailwind CSS 3 + kit completo shadcn/ui (Radix)
- React Router (rota única em `/`), lucide-react (ícones)
- Estado global em `src/contexts/AppStateContext.tsx` (sem backend)

## Áreas e telas

| Tela | O que faz |
|---|---|
| **Área de Trabalho** (Dashboard) | Indicadores da empresa ativa, fila de atendimento e atalhos por segmento ativo |
| **Agenda** | Grade semanal (domingo a sábado, derivada da data selecionada) com blocos coloridos por serviço; clicar em uma célula abre o agendamento já naquela data; remarcação pelo próprio bloco |
| **Atendimento** | Painel do ciclo de vida do atendimento (fila/triagem, iniciar, concluir) |
| **Atendimento Clínico** | Fila clínica com triagem e abertura direta do prontuário do pet |
| **Tutores e Pets** | Visão 360° de tutores e pets, cadastro rápido local, atalho para o prontuário |
| **Prontuário Clínico** | Anamnese, peso/BCS, vacinas, prescrições (medicamento e tratamento), exames com análise, devolutiva ao tutor e impressão de receita |
| **Internação** | Leitos (UTI, isolamento, comum), estadias e evoluções clínicas |
| **Estoque** | Itens, níveis mínimos, ajuste manual (`adjustStock`) e baixas automáticas por prescrição |
| **Equipe** | Profissionais, papéis (CRMV exigido para atos médicos) e status |
| **Integração Meu Bichu** | Fila de eventos despachados ao app do tutor, vínculos de tutores e botão "Simular entrega" |
| **Comercial** | PDV demonstrativo, catálogo de produtos e serviços |
| **Pet Shop (varejo)** | PDV com ração sob medida (kg × preço/kg), catálogo, estoque com transferências entre lojas, encomendas, promoções e painel consolidado — estado em `src/contexts/RetailStateContext.tsx` |
| **Configurações** | Temas Editorial Ice / Carbon Grid, dados cadastrais, matriz de segmentos por empresa, módulos e integrações planejadas, e download do código-fonte |

Perfis de acesso (demonstração): administrador, veterinário (com CRMV), recepcionista e
groomer — atos privativos médicos só liberados para perfis com credencial.

## Matriz de segmentos por empresa

Em `src/data/demoData.ts` (`SEGMENT_MATRIX`) e na tela Configurações:

- **Núcleo comum** (todos os segmentos): Área de Trabalho, Agenda, Atendimento, Tutores e Pets,
  Comercial e Configurações.
- **Clínica Veterinária**: 100% desenvolvida — Atendimento Clínico, Prontuário Clínico,
  Internação, Estoque, Equipe e Integração Meu Bichu.
- **Pet Shop (varejo pet)**: módulo completo — PDV, Catálogo, Estoque/Transferências,
  Encomendas, Promoções e Painel consolidado. Estado isolado em
  `src/contexts/RetailStateContext.tsx` (envolve o `AppStateProvider`), dados demo em
  `src/data/retailData.ts`; multi-loja via flag `retailMultiStore` no `BusinessCompany`.
  O petshop não define serviços de grade própria — a grade da agenda vem da união dos demais
  segmentos ativos cruzada com os serviços da empresa (`src/lib/segmentServices.ts`).
- **Banho & Tosa, Creche, Hotel e Passeios**: recebem o núcleo comum; telas específicas por
  segmento são o próximo passo do produto.
- **Empresa multi-segmento**: cada empresa declara quais segmentos opera
  (`activeSegments` + `toggleSegment`); a navegação lateral reage imediatamente, e uma empresa
  pode manter todos os segmentos ativos ao mesmo tempo — cenário final desejado.
- **Cadastro de pet/tutor reativo**: as seções do cadastro derivam de
  `getPetSectionsForSegments(activeSegments)` (`src/lib/segmentServices.ts`) e são renderizadas
  por um único componente, `src/components/pet/PetSegmentSections.tsx` (vacinas/CRMV na clínica,
  recompra no varejo).

## Comunicação ERP → Meu Bichu (camada de despacho simulada)

Todo evento clínico relevante (vacina aplicada, medicamento prescrito, tratamento prescrito,
consulta concluída, peso registrado, exame lançado, lembrete de retorno) passa por
`dispatchMeuBichuEvent` / `makeMeuBichuEvent` (`src/lib/clinicalRules.ts`):

- o evento é endereçado a uma **área** do app do tutor (Consultas, Vacinas, Medicações,
  Tratamentos, Peso, Exames) derivada automaticamente do tipo;
- o evento entra "na fila" e a tela Integração Meu Bichu tem o botão **Simular entrega**;
- **não há envio real**: é uma camada de despacho simulada, pronta para plugar em um servidor
  quando o backend existir.

## Análise de exames (regrada — não é IA)

`src/lib/clinicalRules.ts` implementa análise por regras:

- **Faixas de referência por espécie** (canino/felino) para hemograma, bioquímica e T4/TSH;
- o resultado textual é interpretado no formato `parâmetro: valor` (aceita vírgula decimal);
- status por linha: dentro, acima, abaixo, **crítico** (fora da faixa + 50% da amplitude) ou
  desconhecido (sem faixa cadastrada);
- **discrepâncias ≥25%** entre o exame atual e exames anteriores do mesmo pet/parâmetro;
- resumo ("N de M parâmetros fora do padrão") e lista formatada que alimenta o evento Meu Bichu.

## Temas

- **Carbon Grid** (padrão): fundo grafite escuro `#15191d`, painéis `#222b32`, texto `#edf2f5`,
  destaque vinho `#783c50`.
- **Editorial Ice**: fundo gelo `#f3f5f2`, cartões brancos, verde editorial `#273a31`, ação em
  vinho `#783c50`.

A escolha fica em `src/contexts/ThemeContext.tsx` e persiste em `localStorage`.

## Dados de demonstração

`src/data/demoData.ts` e `src/data/clinicExtras.ts` carregam empresas, unidades, perfis,
tutores, pets, agenda, estoque, equipe, prontuários e eventos Meu Bichu **em memória**;
`src/data/retailData.ts` carrega lojas, produtos, movimentações, encomendas, promoções e
vendas do varejo pet (incl. o cenário multi-loja `comp_shopping` com 3 lojas). Ao
recarregar a página, tudo volta ao estado inicial de demonstração.

## Rodando o projeto

```bash
npm install
npm run dev      # servidor de desenvolvimento
npm run build    # build de produção
npm run lint     # oxlint
```
