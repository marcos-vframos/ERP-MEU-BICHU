# Prompt-modelo para executar modificações neste sistema

Use o texto abaixo como gabarito ao pedir modificações (para um desenvolvedor, para um agente
de código ou para você mesmo planejar). Quanto mais concreto o pedido, menos retrabalho.

---

## O prompt-modelo

```
Contexto do projeto:
- Painel integrado de gestão pet (fusão ERP WORK + Meu Bichu Pro), React + Vite +
  TypeScript + Tailwind + shadcn/ui, rota única "/" com troca de telas por estado interno.
- SEM banco de dados: todos os dados são de demonstração em memória
  (src/data/demoData.ts, src/data/clinicExtras.ts), orquestrados por
  src/contexts/AppStateContext.tsx (useAppState). Nada persiste além do tema (localStorage).
- Arquitetura multi-segmento: núcleo comum (Área de Trabalho, Agenda, Atendimento,
  Tutores e Pets, Comercial, Configurações) + segmentos declarados por empresa
  (activeSegments/toggleSegment). O segmento Clínica Veterinária está 100% desenvolvida
  (Atendimento Clínico, Prontuário Clínico, Internação, Estoque, Equipe, Meu Bichu) e o
  segmento Pet Shop (varejo pet) também (PDV, Catálogo, Estoque/Transferências, Encomendas,
  Promoções, Painel consolidado — estado em src/contexts/RetailStateContext.tsx, dados em
  src/data/retailData.ts, multi-loja via flag retailMultiStore).
- A grade da Agenda é semanal (domingo→sábado) e os serviços exibidos derivam de
  src/lib/segmentServices.ts (getServicesForSegments / getPetSectionsForSegments); as
  seções do cadastro de pet/tutor reagem ao segmento ativo via PetSegmentSections.

Modificação pedida:
- Área/tela afetada: [ex.: "Prontuário Clínico → aba Vacinas"]
- Arquivos que acredito estarem envolvidos: [ex.: src/pages/ProntuarioClinicoView.tsx]

Comportamento atual (o que acontece hoje):
- [cite TEXTOS e VALORES exatos que aparecem na tela, ex.: o botão se chama
  "Registrar dose" e hoje não valida lote duplicado]

Comportamento esperado (critérios de aceite):
1. [observável pelo usuário, ex.: "ao salvar dose com lote já existente para o pet,
   mostrar aviso e não duplicar a linha"]
2. [...]
3. [...]

Restrições permanentes (não quebrar):
- Núcleo comum + segmentos: telas de segmento só aparecem com o segmento ativo.
- Comunicação ERP→Meu Bichu é camada de despacho SIMULADA (dispatchMeuBichuEvent /
  makeMeuBichuEvent) até existir backend — não inventar envio real.
- Análise de exames é REGRADA (faixas de referência por espécie + discrepância ≥25%),
  não IA.
- Dados demo em memória: não introduzir banco nem persistência além de localStorage.

Ao terminar: rodar QA (lint, typecheck, build) e commitar.
```

## Como preencher cada bloco

1. **Área/tela afetada** — use o nome EXATO como aparece na navegação lateral
   ("Prontuário Clínico", não "ficha do animal"). Se souber, cite o arquivo:
   as telas vivem em `src/pages/*View.tsx` e o roteamento delas em `src/pages/Index.tsx`.
2. **Textos e valores exatos** — copie o rótulo do botão, a mensagem de erro ou o valor que
   vê na tela entre aspas. "O botão de salvar não funciona" é ambíguo; "clicar em
   'Registrar dose' fecha o diálogo sem adicionar a linha na tabela" é acionável.
3. **Comportamento esperado** — escreva critérios de aceite observáveis, um por linha,
   no ponto de vista de quem usa ("ao X, acontece Y"). Evite misturar solução e problema:
   diga o resultado desejado e deixe a implementação com quem executa.
4. **Restrições permanentes** — mantenha o bloco inteiro em todo pedido; elas protegem
   decisões já tomadas do produto.

## Exemplos

### Bom pedido

> Na tela **Estoque** (src/pages/EstoqueView.tsx), ao clicar em "Ajustar" no item
> "Amoxicilina 50mg/mL", o campo aceita valores negativos maiores que o saldo e o item
> fica com saldo -5. Comportamento esperado: bloquear ajuste que deixe o saldo negativo,
> exibindo o aviso "Saldo não pode ficar negativo" e mantendo o saldo anterior.
> Critérios de aceite: (1) ajuste de -999 em item com saldo 3 mostra o aviso; (2) saldo
> permanece 3; (3) ajuste válido continua funcionando. Restrições: manter dados em memória.

_Por que é bom:_ cita tela, arquivo, texto exato, comportamento atual, esperado e critérios.

### Mau pedido

> "Melhora o sistema de estoque e arruma os bugs."

_Por que é mau:_ sem tela, sem texto exato, sem comportamento atual nem esperado — obriga
quem executa a adivinhar o que é "bug" e o que é "melhora", e normalmente entrega outra coisa.

### Bom pedido (nova funcionalidade)

> Adicionar na tela **Configurações** um cartão "Exportação" com um botão "Baixar
> código-fonte (.zip)" que baixa todos os arquivos do projeto preservando as pastas,
> incluindo README.md e PROMPT_MODIFICACOES.md. Critério de aceite: o .zip abre e contém
> src/, README.md e PROMPT_MODIFICACOES.md.

---

## Mapa rápido do código (para citar nos pedidos)

- `src/contexts/AppStateContext.tsx` — estado global (empresas, pets, agenda, prontuários,
  estoque, equipe, eventos Meu Bichu) e ações (`adjustStock`, `dispatchMeuBichuEvent`, ...).
- `src/contexts/RetailStateContext.tsx` + `src/data/retailData.ts` — módulo de varejo pet
  (PDV, catálogo, estoque, transferências, encomendas, promoções).
- `src/lib/segmentServices.ts` — serviços por segmento e seções do cadastro de pet/tutor;
  `src/components/pet/PetSegmentSections.tsx` — renderização dessas seções.
- `src/data/demoData.ts` / `src/data/clinicExtras.ts` — dados de demonstração em memória.
- `src/lib/clinicalRules.ts` — faixas de referência, análise de exames e eventos Meu Bichu.
- `src/pages/Index.tsx` — qual tela aparece e em qual condição (segmento ativo).
- `src/pages/AgendaView.tsx` — grade semanal de agendamentos (dias × horários).
- `src/pages/*View.tsx` — uma tela por arquivo; `src/components/ui/` — kit shadcn.
- `src/contexts/ThemeContext.tsx` — temas Editorial Ice e Carbon Grid.
- `src/lib/sourceSnapshot.ts` — download do código-fonte (Configurações → Exportação).
