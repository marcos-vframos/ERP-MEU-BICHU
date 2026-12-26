# CICLO 021 — Compras persistentes (fase 4/10 do plano operacional)

## Escopo e separação de ambientes

Marcos autorizou desenvolver a fase 4 em paralelo, mantendo a fase 3 pendente de aceite clínico.
O trabalho não autoriza migração no banco remoto nem publicação no serviço que atende a conta real.
Base de engenharia: branch oficial `dev/chatgpt`, commit `7b1f174d4b3b8537b069fb91150854868dbee2f2`.

O módulo real de compras fica no acesso autenticado, em `/?area=compras` e na navegação da unidade.
A interface demo preexistente continua inalterada; não há fallback da sessão real para dados fictícios.
A migração nova é aditiva; não modifica dados clínicos, agenda, cadastros ou permissões existentes.
A autorização por unidade usa os vínculos e a sessão já validados no servidor; papel administrativo requer AAL2 conforme o modelo vigente.

## Operações

- Fornecedores e catálogo por unidade, incluindo SKU, unidade de medida, custo de referência e mínimo.
- Cotações registradas e comparação de preço para produto e quantidade equivalentes.
- Pedidos em rascunho, aprovação, cancelamento antes do primeiro recebimento e recebimentos parciais/totais.
- Recebimento: uma transação grava o evento e os itens recebidos, incrementa o saldo de entradas e registra uma obrigação financeira com vencimento. Não é pagamento nem emissão fiscal.
- Reposição: quando saldo está abaixo do mínimo, sugere atingir 2× o mínimo descontando as quantidades ainda pendentes de pedidos aprovados. O operador revisa e confirma o pedido; não há compra automática.
- Curva ABC pelo valor efetivamente adquirido nos recebimentos, não pelo consumo/venda/margem.

## Contrato e segregação

RPCs públicas v1, SECURITY INVOKER, com implementação privilegiada e escopo fechado em schema privado:

- `erp_purchase_query_v1(p_unit_id, p_action, p_payload)`: ações `workspace` (payload vazio, retorna dados do escopo permitido) e `command.status` ({key}, confirma apenas o comando gravado do ator original na mesma unidade).
- `erp_purchase_command_v1(p_unit_id, p_action, p_payload, p_idempotency_key)`: `supplier.create`, `product.create`, `quote.create`, `order.create`, `order.approve`, `order.cancel`, `order.receive`.

| Responsabilidade | Papéis |
| --- | --- |
| Consulta de compras | owner, admin, manager, buyer, stockkeeper, finance |
| Criar fornecedor, produto, cotação e pedido | owner, admin, manager, buyer |
| Aprovar ou cancelar | owner, admin, manager |
| Receber mercadoria | owner, admin, manager, stockkeeper |
| Consultar títulos de compras | owner, admin, manager, finance |

Chaves idempotentes por unidade e ator, hash do payload, transação protegida por trava concorrente e registro de auditoria. Todas as tabelas novas privadas possuem RLS, sem acesso direto do navegador.

## Reconciliação e precisão

- Se a resposta de uma gravação se perder, o navegador guarda somente hash da intenção e chave, separados por ator e unidade na sessão, sem persistir o payload ou dados pessoais de fornecedores. A interface bloqueia troca de área/unidade enquanto a resposta estiver incerta e a repetição usa a mesma chave.
- Ao recarregar, consulta `command.status`; remove o marcador somente se o servidor confirmar a gravação. Ausência de confirmação não indica rollback nem permite gerar outra chave. Na mesma sessão, uma nova intenção distinta fica bloqueada enquanto houver marcador pendente; ao fechar a aba completamente o armazenamento de sessão pode ser perdido e exige conferência do histórico antes de repetir.
- Centavos por item com arredondamento cumulativo no SQL e cálculo inteiro na UI; limite R$ 10 bilhões por cotação/pedido e R$ 1 trilhão de recebimentos acumulados por unidade, saldo máximo de 1 trilhão por produto. A curva ABC inclui o item que cruza cada limiar (80%/95%).
- Comprador e estoquista não recebem títulos financeiros; o backend retorna `canReadPayables=false`.

## Limites de escopo e decisões de produto

- O estoque deste ciclo contabiliza **entradas das compras**, não vendas, perdas, devoluções, validade, transferências ou consumo clínico. Não tratar como estoque completo. O módulo geral de estoque ainda precisa de integração.
- As obrigações de compras são **contas a pagar originadas de recebimentos**, não o financeiro geral, pagamentos, conciliação, margem, impostos ou contabilidade.
- Catálogo e fornecedores por unidade nesta primeira versão; catálogos compartilhados entre unidades, fornecedores corporativos, condições comerciais (frete, tributos, descontos por faixa, prazo), importação fiscal e comunicação externa do pedido ainda não fazem parte do contrato.
- A comparação de cotações usa preço unitário da mesma quantidade de produto; não simula custo fiscal total.
- Não há paginação/limites de data na consulta de workspace; testar cardinalidade e implementar paginação antes de escalar o módulo para volumes grandes.
- Não alterar fornecedor, SKU ou pedido já criado nesta versão; cancelamento antes de recebimento e novo pedido preservam o histórico. Devoluções e estornos exigem fluxo dedicado e auditável.

## Validação e rollback

1. Executar lint estrito, os dois typechecks, build, regressões anteriores e os testes de compras em PGlite e PostgreSQL nativo.
2. Exercitar fluxo no navegador com SQL versionado em base efêmera, autenticação/HTTP de fixture.
3. Revisão independente da SQL, fronteiras de escopo, concorrência, idempotência, precisão e UI.
4. Após autorização de publicação: conferir estado remoto, realizar backup atualizado e ensaio de recuperação, aplicar somente a nova migração versionada no projeto expressamente autorizado (sem `db push` indiscriminado), validar RPCs com perfis e usuários de teste, publicar a interface correspondente e solicitar aceite real.
5. Se houver regressão após deploy, reverter primeiro a interface ao commit aprovado e preservar transações registradas. Não remover tabelas nem restaurar o backup por cima de operações legítimas posteriores; rollback de dados requer plano de reconciliação e aprovação do proprietário.

## Evidências locais — 26/12/2026

- Lint estrito, typecheck app e node, build de produção aprovados; bundle JS >500 kB gera aviso de tamanho pré-existente. Instalação congelada via `npm ci --legacy-peer-deps` conforme Dockerfile.
- Compras: PGlite 11/11 + revisão independente 17/17; PostgreSQL nativo 12/12 + revisão independente 18/18, incluindo concorrência real, autorização, isolamento, MFA, rollback, limites de precisão, reconciliação.
- Navegador Chromium + aplicação React real + RPC SQL de compras em PGlite efêmero: 6/6 cenários (fornecedor/produto, cotação/pedido, aprovação/recebimentos e reconciliação pós-reload, estoque/financeiro/escopo/tema/mobile, marcador não confirmado e papéis).
- No navegador, Auth/JWT e transporte HTTP são fixtures: nenhuma autenticação ou gravação remota foi executada. O conteúdo real de compras ainda não foi publicado ou aceito pelo proprietário.
- Regressões antes das mudanças: fundação PGlite 16/16, agenda PGlite 56/56 e nativo 64/64, cadastros nativo 22/22, clínica PGlite 13/13 e nativo 14/14, grade 5/5.
- Revisão independente reprovou inicialmente precisão monetária e perda de chave de operação incerta; corrigidos e revalidados pelo revisor, com verificação adicional do bloqueio de nova chave em navegador.
- Branch de entrega isolada `dev/chatgpt-ciclo-021`, para não atualizar o ref que alimenta Railway. Sem merge no `dev/chatgpt` ou `main`, sem migração remota, sem deploy. A progressão formal continua 2/10 (20%); fase 3 aguarda aceite clínico; fase 4 está implementada e validada localmente, aguardando publicação autorizada e aceite real.
