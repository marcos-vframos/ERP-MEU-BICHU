# ERP Meu Bichu Work

ERP autenticado multiempresa e multiunidade. Versão publicada na [Railway](https://erp-web-homologacao-homologacao.up.railway.app/). Fonte exclusiva da evolução atual: `dev/chatgpt`.

Módulos ativos: área de trabalho, agenda e atendimento, tutores e animais, equipe, serviços, clínica, compras, CRM, estoque, financeiro, indicadores, PDV e configurações de acesso. A autorização depende dos vínculos reais no Supabase. RH, contratos, transferências, lembretes automáticos e integração externa presentes no histórico demo não constituem operação real publicada.

## Desenvolvimento e verificações locais

- `npm ci --legacy-peer-deps`
- `npm --prefix tests/backend-db ci`
- `npm run check` (lint estrito, TypeScript, unitários, banco local e build)
- `npm run test:native` (regressões e PostgreSQL local com concorrência)

Os testes usam bancos e dados descartáveis. Não usar migrações ou comandos de teste no ambiente real. Ver [AGENTS.md](AGENTS.md), [AUDITORIA](src/docs/AUDITORIA.md) e [PAINEL DE EVOLUÇÃO](src/docs/PAINEL_EVOLUCAO.md). As fases técnicas publicadas não equivalem ao aceite do proprietário.

## Histórico do README anterior à unificação

A seção original abaixo é mantida para recuperação de requisitos, não descreve o fluxo ativo atual.

# Painel Integrado de Gestão Pet — ERP WORK + Meu Bichu Pro

Sistema web (React + Vite + TypeScript + Tailwind + shadcn/ui) que funde o ERP multi-segmento
"WORK" com o aplicativo do tutor "Meu Bichu Pro" em um único painel de gestão para negócios pet.
**Não há banco de dados conectado**: todos os dados são de demonstração, carregados em memória a
cada sessão — nada persiste entre recargas (exceto a preferência de tema, em `localStorage`).

## Stack

- React 19 + Vite + TypeScript
- Tailwind CSS 3 + kit completo shadcn/ui (Radix)
- React Router (rota única em `/`), lucide-react (ícones)
- Estado global em `src/contexts/AppStateContext.tsx` (sem backend)

## Áreas e telas

| Tela | O que faz |
|---|---|
| **Área de Trabalho** (Dashboard) | Indicadores da empresa ativa, fila de atendimento e atalhos por segmento ativo |
| **Agenda** | Grade de horários com serviços coloridos por tipo, agendamento e remarcação |
| **Atendimento** | Painel do ciclo de vida do atendimento (fila/triagem, iniciar, concluir) |
| **Atendimento Clínico** | Fila clínica com triagem e abertura direta do prontuário do pet |
| **Tutores e Pets** | Visão 360° de tutores e pets, cadastro rápido local, atalho para o prontuário |
| **Prontuário Clínico** | Anamnese, peso/BCS, vacinas, prescrições (medicamento e tratamento), exames com análise, devolutiva ao tutor e impressão de receita |
| **Internação** | Leitos (UTI, isolamento, comum), estadias e evoluções clínicas |
| **Estoque** | Itens, níveis mínimos, ajuste manual (`adjustStock`) e baixas automáticas por prescrição |
| **Equipe** | Profissionais, papéis (CRMV exigido para atos médicos) e status |
| **Integração Meu Bichu** | Fila de eventos despachados ao app do tutor, vínculos de tutores e botão "Simular entrega" |
| **Comercial** | PDV demonstrativo, catálogo de produtos e serviços |
| **Configurações** | Temas Editorial Ice / Carbon Grid, dados cadastrais, matriz de segmentos por empresa, módulos e integrações planejadas, e download do código-fonte |

Perfis de acesso (demonstração): administrador, veterinário (com CRMV), recepcionista e
groomer — atos privativos médicos só liberados para perfis com credencial.

## Matriz de segmentos por empresa

Em `src/data/demoData.ts` (`SEGMENT_MATRIX`) e na tela Configurações:

- **Núcleo comum** (todos os segmentos): Área de Trabalho, Agenda, Atendimento, Tutores e Pets,
  Comercial e Configurações.
- **Clínica Veterinária**: 100% desenvolvida — Atendimento Clínico, Prontuário Clínico,
  Internação, Estoque, Equipe e Integração Meu Bichu.
- **Pet Shop, Banho & Tosa, Creche, Hotel e Passeios**: recebem o núcleo comum; telas
  específicas por segmento são o próximo passo do produto.
- **Empresa multi-segmento**: cada empresa declara quais segmentos opera
  (`activeSegments` + `toggleSegment`); a navegação lateral reage imediatamente, e uma empresa
  pode manter todos os segmentos ativos ao mesmo tempo — cenário final desejado.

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
tutores, pets, agenda, estoque, equipe, prontuários e eventos Meu Bichu **em memória**. Ao
recarregar a página, tudo volta ao estado inicial de demonstração.

## Rodando o projeto

```bash
npm install
npm run dev      # servidor de desenvolvimento
npm run build    # build de produção
npm run lint     # oxlint
```
