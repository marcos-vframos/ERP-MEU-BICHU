# AUDITORIA — Fase 00 (v0.0.51)

## Operação Saneamento — 29/12/2026 (revisão local)

Base remota de referência `0e64d4b9da7f5f6f1afc41aefc819ccf38f8a6ef`, árvore `2faec8ecb636fbee0142521a22a8a3f88514ae4d`; exclusivamente `dev/chatgpt`. Backup privado do código restaurado: 289/289 arquivos idênticos, sem extras. SHA-256 `196cee0777aed12d303362dcf696091372886c7bc7d41c4d8fefa16715fd10e7`. Nenhum acesso de escrita ao banco real nesta operação.

- Análise estática AST de 178 módulos: 65 ativos, 2 exclusivos do harness, 111 candidatos classificados, zero imports locais ausentes. Removido apenas `src/components/ui/use-toast.ts` (4 linhas de reexportação redundante, zero consumidores). Mantidos 110 arquivos sem prova de paridade funcional ou exigidos pelo contrato de evolução. Inventário integral em [SANEAMENTO_INVENTARIO.md](./SANEAMENTO_INVENTARIO.md).
- Dez áreas carregadas sob demanda, estado de erro de área isolado, testes unitários e de banco integrados ao comando padrão e incluídas suítes de equipe/catálogo antes omitidas. Configuração nginx ajustada para cache de assets com hash e revalidação dos demais, mais nosniff/referrer-policy. Nenhuma migração ou arquivo de backend alterado.
- Baseline restaurado e recompilado: 1.065.112 bytes de JavaScript inicial. Build após limpeza: 600.827 + 256.049 bytes (856.876, redução de 19,55% em bytes não comprimidos); 19 chunks JS totalizando 1.071.176 bytes. A soma de gzip exibida pelo Vite para a carga inicial é 256,22 kB. O aviso de chunk > 500 kB permanece. Não é medição de latência de rede.
- QA: lint estrito e TypeScript app/node aprovados; Node 28/28; PGlite 214/214 e PostgreSQL nativo 226/226 (sem contar linhas de resumo repetidas). Restauração local de 18/18 migrações em banco vazio, 54/54 tabelas com RLS, 0 CRUD anônimo, 0 CRUD autenticado direto em 41 tabelas privadas, 0 escrita autenticada direta nas públicas, 30 RPC públicas, 41 rotinas SECURITY DEFINER com search_path vazio; 0 execução anônima dessas rotinas. Testes do banco usaram dados descartáveis, não backup de dados reais.
- Riscos remanescentes identificados: tentativa de PDV em sessionStorage pode ser perdida com encerramento da aba; limites de listagem (100 vendas/itens de clínica e 200 de estoque), ausência do exportador de fontes na tela ativa e aceite manual autenticado pendente. A remoção de dependências sem paridade de lockfiles não foi efetuada. A correção dessas questões exige intervenção funcional específica.
- Revisão independente: smoke HTTP local da distribuição produzida 4/4 rotas e 20/20 recursos iguais ao build; 10/10 imports dinâmicos preservados. Chromium indisponível (binário ausente, exit 127) e nginx indisponível: E2E autenticado e nginx -t não executados. Sem alteração remota, deploy, nova branch, serviço ou domínio. Na preparação autorizada para publicação, o Dockerfile passou a executar nginx -t sobre a configuração renderizada com PORT=8080, de modo que erro de sintaxe bloqueie o build antes da troca da imagem. A árvore da branch foi conferida contra o commit de referência; validar o resultado do deploy e a navegação autenticada com usuário autorizado. Não restaurar o banco de produção para reverter esta limpeza.

## Ciclos 026 e 027 · 29/12/2026

A fase 8 foi publicada no commit 8bc50ccc21e2f18737c2d284579e03aab9807bf5, Railway 209ef815-cfae-4ecd-8ba0-16dd296c4648. A migração 025 já foi aplicada. As 52 tabelas anteriores foram conferidas e o backup lógico restaurado em laboratório.

Escopo adotado para o fechamento operacional do PDV no ERP existente. Os dois ciclos reutilizam as consultas autorizadas, sem migração ou gravação adicional. Restritos a proprietário, administrador e gerente da unidade.

- 026 · PDV → Vendas recentes. Pesquisar por referência, produto ou tutor, filtrar por dia local ou meio, abrir venda e baixar comprovante não fiscal TXT. O documento contém dados do cliente e deve ser compartilhado somente com o destinatário correto.
- 027 · Conferência interna de CRM e baixa no caixa. O CSV segue os filtros, sem nomes de tutores. Comprovante ausente ou baixa não verificada exige consulta ao módulo correspondente. Não repetir o recebimento.
- Até 100 vendas recentes da unidade. Sem conciliação bancária, emissão fiscal ou devolução automática. Os totais são de vendas, não o saldo global da empresa.
- QA local em Chromium com SQL real em PGlite e transporte simulado. Seis cenários incluindo perda de resposta, venda única, celular, pesquisa, arquivos, alerta de divergência e restrição de recepção. Suítes de banco PGlite e PostgreSQL nativo e 27 testes Node aprovados. Aceite autenticado pelo titular pendente.
- Reversão da interface pelo deploy anterior da fase 8. Não reverter o banco de vendas.

## Ciclo 025 — PDV em desenvolvimento local · 28/12/2026

Migração local 20261228224000_ciclo_025_pdv.sql. Sem execução remota, backup de produção ou publicação nesta fase. Antes de publicar, confirmar escopo, obter autorização, atualizar backup privado e validar restauração. Após vendas reais, preservar o histórico e corrigir por migração compatível, sem remover tabelas.

Em tests/backend-db, npm test e npm run test:native incluíram respectivamente 8 e 12 casos de PDV. PostgreSQL nativo cobriu concorrência pela mesma chave, pelo último saldo de lote, pelo cashback e pelo desfecho de tentativa em trânsito. Testes também cobriram sessão revogada, isolamento, MFA, voucher, validade, pagamento integral em cashback e rollback por falha injetada. Lotes sem validade cadastrada seguem disponíveis. Lotes que vencem hoje ou já venceram ficam bloqueados.

Chromium local em tests/homologation/browser-phase8-pdv-local.cjs com autenticação e transporte simulados, SQL versionado no PGlite. Quatro cenários aprovados. Em tela de 390 px, 2 kg a R$ 10 com R$ 3 de cashback deram R$ 17 em Pix. Após perda da resposta, a conciliação preservou um recebimento, 3 kg restantes e uma venda visível no desktop. Acesso direto de recepção negado. Agenda e servidor passaram em 27 testes.

## Publicação técnica dos ciclos 023 e 024 — 28/12/2026

- Railway confirmou SUCCESS em f289fcfc-e483-41ac-951b-724989433ac1 com o commit 2bf2f501d1791b30574f03246d5ec627f80a9726. Endereço mantido em https://erp-web-homologacao-homologacao.up.railway.app/. O pacote index-O-K4EfFE.js publicado corresponde ao build npm ci do commit, SHA-256 3806ab735a7fec80948e1b99ede5d0267a962824eb98c853ffb04080739e148e. Pacote acima do aviso de 500 kB.
- Supabase registrou as cinco migrações em uma transação 20261228222619 ciclos_023_024_erp_unificado. Não reaplicar os arquivos individuais nesse banco. As 43 tabelas anteriores sem mudanças mantiveram seus checksums. As outras duas preservaram as 110 permissões anteriores e os três cadastros empresariais com as duas clínicas de teste inativas. 41 permissões adicionadas, 7 tabelas novas protegidas e 8 funções públicas com execução autenticada e sem acesso anônimo.
- Seis rotas HTTP 200. Chromium 390 px com transporte curl do conteúdo publicado confirmou login e redirecionamentos das duas rotas antigas. Testes de operações autenticadas em laboratório. Aceite pelo titular com MFA ainda pendente. Validar na Store a sequência de recebimento, conferência do lote, baixa parcial, estorno, descontos e indicadores.

## CICLOS 023 e 024 — versão unificada do ERP, 28/12/2026

- Base oficial aa0753c, branch dev/chatgpt. Autorização conjunta do titular. Estoque recuperado do ciclo 023 e Financeiro reconstruído no ciclo 024. Layout e catálogo comuns, unidade e menu por perfil. As rotas antigas redirecionam para a aplicação autenticada. Sem provedores de demonstração na raiz.
- Área de trabalho, agenda, atendimento, tutores e animais, serviços, equipe, clínica, compras, CRM, estoque, financeiro, indicadores semanais e configurações de acesso usam os vínculos reais. O perfil proprietário não substitui o veterinário. A integração operacional não abrange os módulos legados exclusivamente demonstrativos de PDV, RH, contratos, transferências e comunicação externa. Código histórico preservado fora da rota ativa.
- Recebimentos positivos de compras geram obrigações. Só baixas e estornos movimentam o caixa. Cancelamento manual, baixa parcial, proteção contra reenvios e resolução de comandos pendentes. O CRM informa descontos de comprovantes externos sem lançar receita em duplicidade. A margem de contribuição exige custos informados e não representa lucro líquido. Não há pagamento bancário, disparo de campanhas ou baixa automática por consulta.
- Backup lógico privado anterior ao lançamento, 45 tabelas e 184 registros. Restauração 45/45 e ensaio das cinco migrações de 28/12 com preservação dos registros. As duas empresas originais de teste são arquivadas, sem exclusão de usuários, vínculos ou histórico. Auth e Storage não fazem parte do backup lógico. Reversão da interface pela versão anterior da Railway, mantendo as tabelas aditivas e registros posteriores.
- QA local aprovado em lint estrito, tipos app/node, build (aviso de pacote grande), Node 27/27, suites completas PGlite e PostgreSQL. Estoque 9+10, oportunidades 5+5, Financeiro 11+17, descontos 5+6. Chromium com autenticação e transporte de teste, SQL local em Compras 6/6, CRM 8/8, Estoque 7/7 e Financeiro com indicadores 8/8. Navegação, MFA simulado, equipe, clínica, serviços e busca passaram. A validação externa autenticada do titular continua pendente.
- Publicação preparada para o serviço existente, sem nova branch ou alteração na main. O registro técnico do deploy deve ser consultado na Railway. Aceite formal anterior preservado.

## CICLO 023 — Fase 6/10: estoque operacional e oportunidades CRM (QA local) — 28/12/2026

- Desenvolvimento isolado sobre `aa0753c`. Migrações aditivas para saldo físico registrado por lote, origens de recebimento, movimentos idempotentes, RLS, papéis, MFA e trava transacional compartilhada com compras. Preserva os recebimentos históricos; não inventa validade nem baixa anterior. Reposição passa ao saldo físico excluindo vencidos, com ressalva explícita da validade desconhecida.
- UI real `/?area=estoque` em código local, consulta a cada 30s enquanto visível, busca, entrada/saída/identificação de lote, alerta de mínimos/validade, histórico recente. O CRM consulta candidatos de campanhas 10/20/30% com saldo positivo, validade 90/60/30 dias, consentimento e nome de produto único compatível com consumo anterior; não emite voucher/redeem nem envia mensagens. Vencido/hoje/sem data não ofertado. Limitações: identidade por nome não SKU, sem transferências, baixa automática PDV/prontuário, financeiro integral, CMV, envio, paginação ampla.
- QA independente: estoque PGlite 9/9 e nativo 10/10 (concorrência); CRM validade PGlite e nativo 5/5 cada; navegador Chromium + PGlite SQL real com Auth/HTTP fixtures estoque 7/7, CRM 8/8 e Compras 6/6; regressões PGlite anteriores verdes. Lint, typechecks e build verde (aviso anterior de bundle grande). Evidências e premissas em [ESTOQUE_CICLO_023.md](./ESTOQUE_CICLO_023.md).
- **Sem publicação nem aceite autenticado remoto; não é nova fase formalmente concluída.** Progresso formal 2/10 (20%), fases 3–5 ainda aguardam aceite humano; fase 6 local aguarda autorização de backup/publicação e validação. Link ativo permanece versão publicada do ciclo 022.


## CICLO 022 — Publicação técnica confirmada (27/12/2026)

- Proprietário autorizou inclusive envio ao repositório público e publicação. Código integrado publicado no commit 5704ae65edba49f1278837f20817b18b595be281 (árvore idêntica à testada localmente), na branch dev/chatgpt. Main e demais serviços preservados.
- Backup lógico privado de 36 tabelas/156 registros, restaurado e comparado 36/36 antes de publicar. Após migrações: 35/35 tabelas de dados com checksum idêntico; 83 permissões anteriores preservadas, 27 novas (110 total). Nove novas tabelas privadas com RLS, sem SELECT direto de authenticated; quatro RPCs públicas, nenhuma executável por anon.
- Supabase: ciclo_022_crm 20261227125947; cadastro_profissionais 20261227125948; catalogo_servicos 20261227130027. O terceiro DDL foi efetivamente aplicado, mas o registro inicial da migração colidiu no timestamp. Verificados hashes exatos dos corpos das duas RPCs, RLS, ACL e permissões; histórico reconciliado por assertiva, sem repetir DDL.
- Railway homologacao, serviço existente: deploy 6d6d262f-8588-4f0b-9937-16b052a0beb2 SUCCESS no commit acima. HTTP 200 em CRM, equipe, serviços, compras e cadastro; bundle index-Cogwk1vN.js com RPCs novas, busca e referência Supabase correta. Hash SHA-256 8d24e8599b44d9ed2876a00f682e66d5f9b959e5f9179acc9bb90466c2536d0c. Rollback do deploy anterior disponível. Nenhuma credencial nem backup enviado ao GitHub.
- **Validação técnica concluída; aceite humano autenticado ainda pendente.** O titular deve testar com MFA e vínculo de proprietário. Progresso formal de fases aceitas permanece 2/10 (20%); fases 3, 4 e 5 aguardam aceite, financeiro/PDV integral permanece pendente. Não declarar integração de receita/estoque geral ou disparo automático de campanhas.


## CICLO 022 — Integração Fase 5 e correções de agenda (27/12/2026)

- Autorização explícita para publicar no ERP existente; integração de fases em branch isolada, preservando ambas as alterações e o isolamento de perfis. Menu inclui CRM, equipe, serviços e compras conforme papéis. Nenhuma alteração de credencial/perfil.
- QA integrado: lint estrito, typechecks app/node, build, suites PGlite e PostgreSQL nativo e Chromium com transporte/Auth fixture aprovados (CRM 7/7, busca/navegação 4/4, serviços/equipe 3/3, cadastro staff e consulta→financeiro demo). Build mantém aviso de bundle grande.
- Backup lógico privado criado e restauração isolada validada; as três migrações novas foram ensaiadas sobre dados restaurados e preservaram linhas existentes. Nenhum conteúdo do backup incluído no repositório.
- Publicação e aceite externo serão registrados após verificação; financeiro/PDV completo ainda demo, agenda não é receita recebida; CRM não envia mensagens automaticamente.


## Ajustes complementares de acesso, agenda e equipe (27/12/2026) — QA isolado

- Diagnóstico do acesso de recepção e da unidade principal sem serviços ou profissionais; busca e cadastros operacionais preparados em branch independente. Ver [AJUSTES_ACESSO_AGENDA_EQUIPE_20261227.md](./AJUSTES_ACESSO_AGENDA_EQUIPE_20261227.md) para escopo, evidências, restrições e pendências. Sem publicação ou migração real, sem novo aceite de fase.

## CICLO 022 — Fase 5/10: CRM e fidelização (implementação local validada; publicação pendente) — 27/12/2026

- Marcos autorizou avançar a fase 5 enquanto valida as fases 3 e 4. Base oficial `64789f0`; branch isolada `dev/chatgpt-ciclo-022`, nenhuma alteração no banco remoto ou na Railway. Fases 3 e 4 permanecem publicadas e pendentes de aceite; progresso formal 2/10 (20%).
- Migração aditiva `20261226095000_ciclo_022_crm.sql`, sete tabelas privadas RLS sem acesso direto autenticado; duas RPCs com escopo por unidade, sessão ativa, papéis owner/admin/manager e AAL2; validação autoritativa, trava, referência única, idempotência e auditoria. Consumos comprovados externamente (não PDV), cashback obrigatório na compra seguinte com saldo remanescente, taxa de 3% até 7% por milhares de compras, premium 8–10% a partir do 13º mês e reset após mais de 30 dias sem consumo. Base líquida paga, valores em centavos, token de prévia vinculado ao estado. Pressupostos de negócio constam no documento do ciclo.
- CRM real em `/?area=crm` no código da branch, sem fallback demo: trajetória, ticket médio, frequência, itens, tutores/pets, consentimento, vouchers de 3 a 10%, campanha em rascunho, flyer PNG 1080×1350 com revalidação de consentimento/validade, simulação explícita de margem e linha de crédito opcional (sem concessão). Histórico integral nos indicadores; listas limitadas a 200 por tutor, preservando vouchers ativos; flag de truncagem.
- Política de vencimento 90/60/30 dias, 10/20/30% implementada e testada como função pura. Campanhas de vencimento ficam indisponíveis até fonte real de estoque por lote; não há integração PDV, baixa estoque, pagamentos/financeiro geral ou mensagem enviada. Simulador de margem não é contabilidade.
- QA CRM: 10/10 + 15/15 PGlite e 11/11 + 16/16 PostgreSQL nativo, incluindo concorrência, progressão e limites, isolamento, MFA, consentimento, idempotência e saldo; revisão independente revalidada. Chromium 7/7 com SQL real PGlite e Auth/HTTP fixture, incluindo 503 após commit, replay, cashback de R$3 e R$2,91, flyer PNG e bloqueio após revogação, 390px mobile e tema. Lint estrito, typechecks app/node e build aprovados; aviso de bundle grande. Regressões das fases anteriores aprovadas. Sem teste Auth externo nesta fase.
- **Não concluída formalmente**: requer confirmação de premissas de negócio, autorização de backup/publicação, validação remota e aceite. Limitações adicionais: paginação ampla, reconciliação caso prévia fique obsoleta antes de confirmar comando perdido, integração de lotes e financeiro/PDV. Evidências e contrato em [CRM_CICLO_022.md](./CRM_CICLO_022.md).


## CICLO 021 — Fase 4/10: publicação autorizada na conta principal (26/12/2026)

- Titular autorizou backup, publicação e validação preservando dados. ERP ativo confirmado: Meu Bichu World / Meu Bichu Store, um vínculo owner. Nome histórico na Railway mantido; outros projetos e main intactos.
- Backup lógico privado `Meu_Bichu_ERP_Backup_Pre_Fase_4_2026-12-26.json` (78.404 bytes, SHA-256 `1e4653a71957baa8e8ded2e5c7b06e3f522040d4dbbd797dcb8f9a6d3d8b2cf2`): 26 tabelas, 114 registros, 26/26 com checksum idêntico antes da migração. Restauração PGlite sobre as oito migrações anteriores: 26/26 e EXCEPT ALL bidirecional sem divergências; primeiro ensaio incluindo ciclo 021 apresentou apenas as 36 novas permissões esperadas, refeito sobre schema pré-migração. Snapshot guardado na Library privada; não contém Auth, Storage, credenciais; não é backup integral de desastre.
- Migração Supabase `20261226165806 ciclo_021_purchases` aplicada no ERP `eddsdxfoassauccpzbie`, SQL idêntico ao blob `d16e32618de3f714693cd4a48035b0bf48568ba1`. 10/10 novas tabelas privadas RLS ativa, sem SELECT/INSERT direto de authenticated; 36 permissões específicas novas. 26/26 tabelas antigas com checksums iguais (role_permissions comparando regras preexistentes).
- QA remoto em transação rollback, claims simuladas SQL sobre sessão existente do owner: leitura real na Store, bloqueio AAL1 e empresa alheia, criação de fornecedor/produto/cotação/pedido e aprovação em empresa fictícia temporária, recebimentos 1,5 + 2,5 unidades, saldo 4, títulos R$49, idempotência. Pós-rollback: zero registros QA e zero fornecedores/produtos/pedidos/recebimentos, novamente 26/26 checksums preexistentes iguais. Não é autenticação externa via navegador. Advisor INFO RLS sem policy (negação intencional) e WARN anterior proteção de senha vazada.
- GitHub dev/chatgpt avançado sem force para `57d6619fd31302c4dc5e55345a46f00576f685eb`. Railway deploy `65661d65-a60c-4361-89a2-9a2a3b47396f` SUCCESS, commit exato; versão anterior `999a78e8-4900-4198-8265-3708f8ea8a73` disponível para rollback. HTTP 200 em /, /?area=compras, /?area=clinica, /?area=cadastro. Bundle `index-CnEAd7iD.js`, SHA-256 `31487e0c5a4ae94b649bca36e98aed34afaeeb4703f48180985fe0d1e4a66171`, contém ambas RPCs e ref do Supabase correto. Link: https://erp-web-homologacao-homologacao.up.railway.app/?area=compras .
- **Publicada e validada tecnicamente; aceite humano ainda pendente. Progresso formal 2/10 (20%); fase 3 pendente de aceite clínico, fase 4 pendente de teste autenticado pelo titular.** Navegação autenticada externa requer MFA do titular; testes Chromium locais já registrados, não equivalem ao navegador remoto. Estoque geral e financeiro integral ainda são fases próprias. Próxima fase, após aceite: CRM (Ciclo 022).


## CICLO 021 — Fase 4/10: Compras (implementação e QA local, sem publicação) — 26/12/2026

- Marcos autorizou desenvolver a fase 4 em paralelo mantendo a fase 3 pendente de validação clínica; não autorizou mudança na produção.
- Base `7b1f174`; entrega em branch isolada `dev/chatgpt-ciclo-021`, preservando `dev/chatgpt` e `main`. Migração aditiva `20261226084000_ciclo_021_purchases.sql`: fornecedores, catálogo, cotações, pedidos, aprovação, cancelamento, recebimentos parciais/totais, entradas de estoque e obrigações financeiras em uma mesma transação. Consulta por unidade; RLS, papéis, MFA, idempotência e auditoria. Acesso financeiro restrito; reconciliação de comando após queda de conexão.
- UI real em `/?area=compras` (somente no código da branch isolada), sem fallback demonstrativo. Reposição considerando pedidos aprovados e curva ABC por valor adquirido. Estoque de compras não é saldo de estoque geral; títulos não são pagamentos efetuados.
- QA local: compras 11/11 PGlite e 12/12 PostgreSQL nativo; revisão independente 17/17 PGlite e 18/18 nativo; 6/6 cenários Chromium com SQL real em PGlite e Auth/HTTP fixture. Lint estrito, app/node typecheck e build aprovados; aviso de bundle grande. Revisão encontrou e corrigiu precisão e chave de operação incerta.
- **Estado formal: 2/10 fases aceitas (20%).** Fase 3 não encerrada; fase 4 sem migração remota, sem deploy e sem aceite externo, portanto ainda não concluída. Próximo passo: autorização de publicação, backup e validação autenticada; depois seguir CRM (Ciclo 022) conforme plano.
- Ver [COMPRAS_CICLO_021.md](./COMPRAS_CICLO_021.md) e testes em `tests/backend-db` e `tests/homologation`. Nenhuma alteração no banco ou Railway real.


## CICLO 020 — Fase 3/10 (publicada em homologação, aceite clínico pendente) — 22/12/2026

- Demo: botão Buscar histórico junto de Emitir receitas, pesquisa por animal/tutor, histórico com atendimentos, prescrições e internações; medicamentos efetivamente administrados (nome, dose com unidade, via, data/hora, autor) no turno correspondente, sem inferir uso a partir da prescrição. Registros demo restritos ao escopo da unidade, em memória da sessão.
- Homologação real: rota `/homologacao/agenda?area=clinica`, busca, prontuário, registro clínico, internação, evolução, administração e alta, trilha imutável, idempotência e travas concorrentes. Turnos 06–12, 12–18, 18–06 (madrugada do turno anterior); autor e fuso do estabelecimento. Não são sugestões de medicamentos ou doses. Veterinário: leitura e escrita; auxiliar: leitura, evolução e administração; recepção e outros perfis negados, inclusive proprietário sem perfil clínico.
- Migração local `20261222210906_ciclo_020_clinical.sql`, aplicada somente ao Supabase homologação como `20261222211344`. Três RPCs públicos SECURITY INVOKER sem execução anônima, cinco tabelas privadas com RLS e sem acesso direto; advisor 13 INFO de RLS sem policy (negação intencional) e WARN prévio de senhas vazadas.
- QA: PostgreSQL nativo 14/14, PGlite 13/13 (inclui isolamento, auditoria, limites de turno, idempotência e concorrência real). QA navegador demo 4/4 e mock isolado da interface clínica 5/5; regressões de agenda, cadastro e identidade visual aprovadas por revisão independente; lint estrito, typecheck app/node e build verdes.
- QA remoto: transação SQL no banco de homologação com perfil clínico fictício temporário e claims simuladas: busca, internação, administração, histórico e rollback total aprovados; pós-rollback 0 memberships clínicos, 0 internações e 0 administrações. RPC real anônimo e conta real com perfil recepção bloqueados. Não houve elevação permanente da conta do proprietário.
- Publicação Railway: deploy `163deae9-c27a-41ab-9947-85dd52bb5f95` SUCCESS, commit `336ae0855d24d0463e019e43dbbdd58f30c532fe`; HTTP 200 em / e /homologacao/agenda?area=clinica; bundle `index-sy88ln_U.js` contém RPC clínico, prontuário, busca e administrações. Hashes de 14 arquivos de código e testes conferidos com o GitHub.
- Pendências: teste externo autenticado com perfil veterinário e aceite humano. Progressão formal mantém 2/10 (20%); a fase 3 está implementada. Busca limitada a 100 resultados; histórico ainda sem paginação; bundle com aviso de tamanho. Produção, main e demais ambientes preservados. Próximo ciclo 021 — Compras, somente depois do aceite.


## ACEITE FINAL — CICLOS 018 e 019 — 22/12/2026

- **CONCLUÍDAS: Fase 1 (CICLO 018) e Fase 2 (CICLO 019). Progresso: 2/10 fases, 20%.**
- Aceite humano explícito do proprietário na conversa MEU BICHU WORK: “confirmo e valido a homologação”.
- Supabase exclusivo de homologação: confirmação de e-mail efetivada, login registrado às 15h55 BRT e membership ativo de recepção na Unidade Homologação A. Contagem de quatro comandos de agenda associados à conta do testador antes da verificação adicional.
- Validação pós-aceite via API real autenticada, cinco verificações PASS: login; criação de tutor independente e vínculo de pet; leitura posterior com persistência; edição de pet e leitura da revisão; isolamento da Unidade B com erro 42501. Dois registros fictícios de QA identificáveis por prefixo QA FICTICIO foram mantidos na unidade de testes para rastreabilidade. Encerrada apenas a sessão local do teste. O navegador externo foi aceito pelo proprietário; o teste adicional automatizado utilizou API, não navegador remoto.
- Evidências locais anteriores dos ciclos 018/019 mantidas abaixo. Deploy de referência: `bb27b9bd-9dbc-4c3d-bcdf-0d7a5c069c66` SUCCESS. Link: https://erp-web-homologacao-homologacao.up.railway.app/
- Dívidas não impeditivas: teste de arraste touch ainda não validado (edição manual equivalente), tamanho de bundle, proteção contra senhas vazadas no plano gratuito. Financeiro e estoque avançados previstos em fases próprias; produção não alterada.
- Próxima fase: 3/10, CICLO 020 — histórico clínico, internação e integração dos medicamentos administrados à evolução de turno. Aguardar comando AVANCE.


## CICLO 019 — Fase 2 de 10 (concluída em homologação) — 22/12/2026

- Cadastro independente de tutor (sem animal), novo pet vinculado, edição de tutor e animal, busca por tutor, telefone e pet, e reutilização imediata do catálogo na agenda autenticada. Dados adicionais opcionais sem inventar contatos na demo; consentimento explícito. Demo aceita tutor+pet e inclusão de novos animais, sem persistência real.
- RPCs versionadas `erp_registry_list_v1` e `erp_registry_save_v1`, validação, idempotência, bloqueio de duplicidades entre cadastro rápido e independente, revisão otimista, isolamento empresa/unidade, MFA e sessão ativa, bloqueio de reatribuição. Dados adicionais privados protegidos por RLS, sem acesso direto de authenticated. Sem exclusão de registros.
- Financeiro e Estoque diretamente visíveis no menu de proprietário de qualquer segmento; Financeiro restrito a perfis autorizados. Financeiro atual permanece demonstrativo, integração contábil, vouchers e fluxo real previstos nas fases 6–7.
- QA local: PostgreSQL nativo cadastro 22/22, PGlite 20/20, lint estrito, typecheck app/node, build e navegador Chromium: Financeiro na clínica e varejo, estoque, cadastro de tutor com dois animais e busca; regressões da agenda e da identidade visual aprovadas. Bundle ainda tem aviso de tamanho.
- Supabase homologação: migração remota `20261222183547` (ciclo_019_registry), conferência de permissões RPC: anon não executa, authenticated executa, wrappers públicos SECURITY INVOKER; três tabelas novas com RLS e sem SELECT por authenticated. Advisor: oito INFO de RLS sem policy (negação intencional nas tabelas privadas) e WARN preexistente de proteção de senhas vazadas. Nenhuma alteração de produção.
- Publicação Railway: deploy `bb27b9bd-9dbc-4c3d-bcdf-0d7a5c069c66` SUCCESS, commit `c34c2c122e5f1df5a72228fa13eddbbe6128f231`; HTTP 200 em / e /homologacao/agenda?area=cadastro; bundle remoto `index-BTvCqUMH.js` contém RPC, cadastro e Financeiro. Navegador local testou a aplicação compilada; tentativa Chromium direto no domínio externo bloqueada por ERR_EMPTY_RESPONSE no ambiente de execução.
- Aceite e verificação autenticada concluídos conforme registro acima; 2/10 fases concluídas.


Auditoria inicial do ERP Meu Bichu 2.0, feita antes de qualquer funcionalidade nova da rodada.
Escopo: todo o `src/` (páginas, componentes, contexts, tipos, lib e dados), permissões,
isolamento entre empresas, cálculos financeiros e regras de agendamento.

**Estado do código auditado:** v0.0.50, QA verde (lint oxlint + typecheck + build), sem banco
de dados conectado — todos os dados são de demonstração em memória.

Legenda da coluna **Estado**:

- **Aplicada** — correção já presente no código nesta versão;
- **Parcial** — existe tratamento, mas com lacunas mapeadas;
- **Pendente** — registrado como problema; correção dependerá de fase futura ou de
  dependência externa.

---

## Complemento do CICLO 018 — identidade visual e visibilidade da agenda (22/12/2026)

- Caso Sede Pompeia (Casa de Ração do Zé): catálogo vazio permitia gravar fallback de banho, omitido pelo filtro de serviços. Bloqueio explícito da criação sem serviço habilitado, caminho para configurar segmentos; registros existentes não desaparecem ao desativar segmento. A criação/edição volta à data e limpa filtros de profissional/situação para localizar o registro. Chave idempotente por intenção na agenda demo.
- Identidade aprovada: tokens claros/escuros globais (incluindo notificações), navegação lateral recolhível e agrupada, botão voltar, seções de configurações navegáveis, controles com feedback e relevo, transições suaves com preferência de movimento reduzido; grade proporcional preservada. Estilos compartilhados aplicados às áreas existentes, sem substituição por mockup.
- QA da versão compilada: lint estrito, typecheck app/node, build, 5 testes da grade, 5 cenários do navegador do ciclo 018 e regressão adicional `tests/homologation/browser-visual-agenda.cjs`: tema, recolhimento, grupos, retorno, bloqueio de catálogo vazio, criação visível após ativação, registro preservado após desativação e responsividade 320/390/768/1366 px. Dados demo exclusivamente; nenhuma alteração de banco. Bundle ainda emite aviso de tamanho (quando maior que 500 kB). 
- Publicação: Railway homologação `2e22b158-a0f0-4781-8f53-d9cd3eb71a5d` SUCCESS, commit `416fc3b1f30aa682626842b21422b3b172b1f42b`. HTTP 200 nas rotas / e /homologacao/agenda; JS e CSS publicados contêm a correção e identidade visual. Teste autenticado de banco continua pendente.
- Fase 1 aceita em homologação conforme registro acima. Sem merge em main.

## CICLO 018 — Fase 1 de 10 (concluída em homologação)

- Cadastro rápido tutor+pet e pet de tutor existente; separação explícita entre demo e API real. RPC transacional com RLS, autorização, idempotência e bloqueio de duplicidades.
- Grade proporcional por minuto, até 600 minutos (10 horas); edição de procedimento, profissional, duração, data e horário; arraste no desktop, destaque e pulso por serviço; atendimento simultâneo respeita capacidade e recursos.
- Auditoria independente encontrou limites da janela e corrida de reatribuição de profissional; ambos corrigidos no servidor, com testes de regressão.
- QA local aprovado: PostgreSQL nativo 64/64 (agenda e contrato) + cadastro 15/15, PGlite 56/56 + cadastro 13/13, HTTP 22/22, Edge 1/1, grade 5/5, harness 28 casos/166 asserts, Chromium demo 5/5. Lint estrito, typechecks e build aprovados.
- Homologação publicada em 22/12/2026: commit `275644117ec76ab6082dc067be9cdaba27108d3a` em `dev/chatgpt`; Railway deploy `e5c064ef-4c31-4638-a5a4-fef0db902dcd` SUCCESS. HTTP 200 nas duas rotas e bundle publicado contém o RPC de cadastro, editor e grade. Migrações remotas `20261222160133` (cadastro) e `20261222161913` (edição), Edge `erp-agenda` v3, health 200 e preflight 204 com origem exata. SQL remoto confirma limite 600 nos dois serviços atuais e RPCs sem execução anônima.
- Auditoria Supabase: cinco INFO RLS sem policy em tabelas privadas (negação intencional); um WARN de proteção de senhas vazadas desativada, avaliar disponibilidade no plano gratuito, sem alterar configurações. Não usar credencial de teste em produção.
- Conta de teste confirmada, vinculada à recepção e aceite externo registrado acima. Arraste touch não validado; alternativa via edição. Nenhuma alteração em produção ou main.

## Atualização CICLO 017 — publicação isolada e QA de infraestrutura

- Homologação navegável publicada em
  https://erp-web-homologacao-homologacao.up.railway.app, exclusivamente pela branch
  `dev/chatgpt`. Produção e `main` permaneceram intactas.
- Falha inicial de imagem causada por ausência do lockfile raiz e referência inexistente no
  Dockerfile. Corrigido com lockfile versionado e `npm ci --legacy-peer-deps`.
- O lint atualizado encontrou `useRetailState` dentro de `try/catch`; corrigido para
  chamada direta e incondicional. A hierarquia obrigatória de providers foi preservada.
- CORS do gateway validado externamente: 204 e `Access-Control-Allow-Origin` exato para a
  homologação Railway; nenhuma origem wildcard.
- Pendência real: bundle principal ~3,04 MB (731,57 kB gzip), requer code splitting. Os demais
  módulos seguem demonstrativos e não foram reclassificados como concluídos.

## 1. Matriz de rastreabilidade — problemas conhecidos (levantados pelo usuário)

| #   | Problema                                                      | Estado             | Onde está no código                                                                                                                                                                                                    | Observações / dependência externa                                                                                                                                                                                                           |
| --- | ------------------------------------------------------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Dados operacionais em memória (nada persiste entre recargas)  | Pendente           | `src/contexts/AppStateContext.tsx` (todo o estado), `src/data/*` (semente demo)                                                                                                                                        | Bloqueia as Fases 01 e 02 — requer banco de dados conectado. A preferência de tema persiste em `localStorage` (`src/contexts/ThemeContext.tsx`).                                                                                            |
| 2   | Credenciais demo no frontend (usuários/senhas no bundle)      | Pendente           | `src/data/credentialData.ts`, `src/lib/accessControl.ts` (`DEMO_INDIVIDUAL_CREDENTIALS`, `generateTemporaryPassword`), `src/components/LoginModal.tsx`                                                                 | Requer backend de autenticação (Fase 02). Hoje o login é uma simulação local legítima e declarada; nenhuma senha real deve ser usada.                                                                                                       |
| 3   | Agendamentos simultâneos                                      | Parcial (Aplicada) | `src/contexts/AppStateContext.tsx` — `createAppointment` (~L1103–1130): checagem de sobreposição real de intervalos `[início, fim)` por profissional + unidade + data, ignorando cancelados/no-show                    | Valida apenas colisão profissional×unidade×data. Não valida sala/recurso, não há lock transacional (impossível sem backend). O encaixe paralelo por coluna de profissional na grade (`AgendaWeekGrid`) é comportamento desejado do produto. |
| 4   | Reagendamento sem validação de conflito                       | Pendente           | `src/contexts/AppStateContext.tsx` — `updateAppointmentStatus`, ação `'reschedule'` (~L1209–1227): aplica `newDate`/`newTime` sem checar sobreposição                                                                  | Correção simples e local, mas altera comportamento — ficou registrada para a próxima rodada (não alterar comportamento nesta auditoria).                                                                                                    |
| 5   | Indicadores sem filtro consistente de empresa/unidade/período | Parcial            | `src/pages/DashboardView.tsx` (filtra empresa, janela do dia), `src/pages/BiView.tsx` (filtra empresa + semana, com seletor de unidade no varejo), `FinanceiroView` (filtra empresa, sem período)                      | Cada tela filtra por empresa ativa (`companyId === currentCompany.id`), mas a janela de período difere por tela. Padronização de período → Fase BI.                                                                                         |
| 6   | Preços de serviços no código                                  | Pendente           | `src/contexts/AppStateContext.tsx` L1155 (`price: data.service === 'banho_e_tosa' ? 180 : ...`), `src/data/demoData.ts` `DEMO_SERVICES` (sem campo de preço), `src/data/demoData.ts` (preços demo de produtos ~L1004+) | Requer tabela de preços editável por empresa (Fase de configuração + banco).                                                                                                                                                                |
| 7   | Assinaturas digitais apenas locais                            | Pendente           | `src/pages/ContratosView.tsx` (nome + CPF/CNPJ do responsável, ~L250–277 e L322–326), `src/pages/professional/ProfessionalPanelView.tsx` (assinatura de documentos clínicos)                                           | A assinatura é um registro declarativo em memória — sem ICP-Brasil/certificado/terceiro (ex.: gateway de assinatura). Bloqueada por dependência externa.                                                                                    |
| 8   | Consentimentos automáticos                                    | Pendente           | `src/contexts/AppStateContext.tsx` — `registerTutorAndPet` (~L1282–1284): `consentGranted: true` + `consentScopes: ['identity','health']` sem aceite explícito do tutor                                                | O cadastro rápido da recepção marca o consentimento por padrão. Corretível no produto (checkbox de aceite com registro de data/hora) — registrado para fase futura.                                                                         |

## 2. Matriz de rastreabilidade — achados da varredura completa

| #   | Achado                                                                                                                                                                                                                                  | Estado                               | Onde                                                                                                                                                                                                                                                        | Observações                                                                                                                                                                                                                                                                                                                                     |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 9   | Arquivos órfãos (nenhum importador no app): `src/pages/ProntuarioView.tsx`, `src/pages/ProfessionalPanelView.tsx`, `src/pages/LoyaltyView.tsx`, `src/pages/VaccineReminderView.tsx`, `src/pages/professional/ProfessionalPanelView.tsx` | Pendente                             | ver coluna "Onde"                                                                                                                                                                                                                                           | `VaccineReminderView` + `src/lib/consultationReminders.ts` (sem importador) são a fila de lembretes pronta mas ainda sem tela/menu no nav — pendência conhecida do produto. Os demais são versões antigas/superseded (ex.: `professional/ProfessionalAreaView` é o painel usado em `Index.tsx`). Exclusão proposta em rodada de limpeza futura. |
| 10  | Código duplicado: duas `ProfessionalPanelView`, `EmptyState`/`LoyaltyView`/`VaccineReminderView` com export default + named duplicados                                                                                                  | Pendente                             | `src/pages/ProfessionalPanelView.tsx` vs `src/pages/professional/ProfessionalPanelView.tsx`; exports duplicados em `EmptyState.tsx`, `LoyaltyView.tsx`, `VaccineReminderView.tsx`, `AgendamentoOnlineView.tsx`                                              | Cosmético; sem efeito em runtime. Limpeza futura.                                                                                                                                                                                                                                                                                               |
| 11  | Rota `default` duplicada no `renderView` (if morto: mesmo retorno nos dois ramos)                                                                                                                                                       | Aplicada                             | `src/pages/Index.tsx` fim do `switch` (~L363)                                                                                                                                                                                                               | Corrigido nesta auditoria: ramo morto removido, comportamento preservado (rota desconhecida/desligada → Área de Trabalho).                                                                                                                                                                                                                      |
| 12  | Isolamento entre empresas no estado global                                                                                                                                                                                              | Aplicada (parcial por natureza demo) | Padrão verificado em todas as telas: filtros `companyId === currentCompany.id` (Agenda, Atendimento, Atendimento Clínico, Estoque, Equipe, Financeiro, BI, Dashboard, Balcão). Varejo em contexto próprio (`RetailStateContext`) com `companyId`/`storeId`. | Restrição de unidades da sessão via `sessionAllowedUnitIds` (`src/lib/accessControl.ts` L304): credencial individual restringe à unidade dela; gate no `handleSetUnit` (`AppStateContext` ~L907). Perfis demo = sem restrição (null), por desenho.                                                                                              |
| 13  | Permissões e menu                                                                                                                                                                                                                       | Aplicada                             | `src/lib/accessControl.ts` (`BALCAO_VIEWS`, `credentialMenuViews`, `MANAGEABLE_PROFILE_IDS`), `src/pages/Index.tsx` (menu = união das áreas da credencial individual; gate de módulos via `modulesEnabled`), `src/lib/companyModules.ts`                    | Atos privativos médicos exigem credencial/CRMV (regra de produto mantida).                                                                                                                                                                                                                                                                      |
| 14  | Cálculos financeiros                                                                                                                                                                                                                    | Aplicada (com ressalva demo)         | `src/contexts/AppStateContext.tsx`: receita de atendimento idempotente por `originId` (~L1536), comissão idempotente por `appointmentId` (~L1557), baixa/estorno de lançamentos; `src/contexts/RetailStateContext.tsx` L328/634: receita do PDV conciliada  | Comissão calculada `Math.round(preço × percent) / 100` (centavos). Ressalva: sem persistência, o "caixa" é derivado dos lançamentos da sessão. Comissão de vendas do PDV ainda não gerada (só de atendimentos).                                                                                                                                 |
| 15  | Idempotência de marcações                                                                                                                                                                                                               | Aplicada                             | `createAppointment`: chave derivada `book_${empresa}_${unidade}_${data}_${slot}_${pet}` + `IDEMPOTENCY_STORAGE_KEY`                                                                                                                                         | Mesma convenção das filas de lembretes (chave derivada do agendamento, nunca índice).                                                                                                                                                                                                                                                           |
| 16  | Análise de exames                                                                                                                                                                                                                       | Aplicada                             | `src/lib/clinicalRules.ts` — faixas de referência canino/felino (~L32–65), parser `parâmetro: valor` com vírgula decimal, status crítico (50% da amplitude), discrepâncias ≥25%                                                                             | Regrada, não é IA — decisão de produto vigente.                                                                                                                                                                                                                                                                                                 |
| 17  | Integrações (Meu Bichu, WhatsApp, Pix)                                                                                                                                                                                                  | Parcial por desenho                  | `dispatchMeuBichuEvent`/`makeMeuBichuEvent` (`src/lib/clinicalRules.ts`), telas de lembretes com aviso explícito de "despacho SIMULADO"; Pix gera código copia-e-cola local (`src/types/pix.ts`)                                                            | Nenhuma integração externa é real — tudo simulado e **declarado como simulado** na UI, conforme regra do documento mestre ("nada essencial apenas demonstrativo" exige sinalização honesta).                                                                                                                                                    |

## 3. Dependências externas que bloqueiam correções

| Dependência                                               | Bloqueia                                                             |
| --------------------------------------------------------- | -------------------------------------------------------------------- |
| Banco de dados conectado                                  | Problemas #1, #2; Fases 01, 02 e 19 do documento mestre              |
| Gateway de WhatsApp / SMS                                 | Envio real de lembretes (hoje despacho simulado)                     |
| Gateway de pagamento / Pix                                | Conciliação real de recebimentos (hoje código copia-e-cola local)    |
| Serviço de assinatura digital (ICP-Brasil ou equivalente) | Validade jurídica das assinaturas de contratos e documentos clínicos |

---

## 5. Atualização CICLO 003 — QA / ISSUE #4 (v0.0.63)

- **Issue #4 ("67 avisos de lint")**: NÃO se reproduz na main atual. O QA desta rodada —
  `pnpm lint` com o oxlint do lockfile (versão do lockfile, sem atualizar) — terminou com
  **0 erros e 0 avisos, em 3 execuções consecutivas**, e typecheck + build de produção
  ficaram limpos. Os avisos já haviam sido corrigidos na v0.0.62 (CICLO 002). O import não
  usado relatado em `src/services/agenda/agendaApi.ts` (commit 2fa4c3b) também não existe
  mais no estado atual. Detalhe completo em `src/docs/QA_ISSUE4.md` e no CICLO 003 do
  `src/docs/PAINEL_EVOLUCAO.md`.
- **Pendência**: o ChatGPT validar o QA na branch dele (commit 2fa4c3b) e confirmar se os
  avisos vêm de lá.

## 6. Atualização CICLO 015 — Transferência ao ChatGPT (v0.0.79)

Com este ciclo o **Skip encerra suas intervenções** no repositório e o **ChatGPT assume
integralmente o desenvolvimento**. O histórico acima (Fase 00, CICLOS 002/003 e matrizes)
fica preservado sem alteração.

- **Base**: v0.0.78 (commit `c2d8e15`), QA verde. Versão resultante: **v0.0.79**.
- **Auditoria do ChatGPT (PR #5, comentário 7924438081) — ponto corrigido**:
  `testRotasOficiaisEredirect` no harness (`src/services/agenda/__tests__/httpAgendaApi.harness.ts`)
  mockava `data: []` uniforme para as cinco rotas oficiais, contradizendo a validação de
  conteúdo POR MÉTODO do adapter (create exige `AgendamentoV1`, status exige `data` ausente,
  availability exige `DisponibilidadeV1` coerente com a janela). Corrigido com resposta POR
  ROTA — sem silenciar regras de lint e sem desativar/ENFRAQUECER validações do adapter.
- **Integração real conferida**: 5 rotas oficiais sobre
  `https://eddsdxfoassauccpzbie.supabase.co/functions/v1/erp-agenda`; JWT real via
  `supabase.auth.getSession()`; 409 sem fallback silencioso; idempotência por intenção
  (`withIdempotencyKey`); logout volta ao DEMO; blocos de 120 min = 2 slots verticais.
- **Harness (26 casos)**: escrito e compilando; **NÃO EXECUTADO neste ambiente** (sem shell
  para `npx tsx`) — não declarado aprovado. Comando: `npx tsx src/services/agenda/__tests__/run-agenda-tests.ts`.
- **QA deste ciclo (real)**: lint 0 erros/0 avisos, typecheck e build de produção limpos,
  antes do commit. Nada em `supabase/`, sem merge, sem deploy.

### Atualização CICLO 002 (v0.0.62)

- **Lint**: oxlint sem avisos, typecheck e build de produção verdes no estado atual —
  os "67 avisos" da issue #4 não se reproduzem na main atual (resultado do QA executado
  nesta rodada; sem acesso à issue original).
- **Preparação API v1 de agenda**: contrato tipado + pontos de encaixe criados em
  `src/services/agenda/` (ver `src/docs/AGENDA_API_V1.md`), sem chamadas de rede e sem
  alterar comportamento das telas.


## Atualização CICLO 007 — QA e backend de agenda (21/12/2026)

- **Issue #4 encerrada**: main `f9a99c43fe07bdb7273a2cd7424e52506a4cfa92` v0.0.69, idêntica em código a `2247d9a`; 173 hashes textuais conferidos, instalação frozen, oxlint 1.71.0 (142 arquivos analisados) 0 erros/0 avisos com --deny-warnings, typecheck app/node aprovado, build aprovado com alerta de chunk >500kB. Evidência: comentário 7913144734.
- API de agenda: cinco endpoints HTTP e cinco RPCs v1, migrações versionadas, teste de isolamento por empresa/unidade, MFA administrativo, sessão revogada, autorização, conflito transacional e idempotência. Ver `AGENDA_BACKEND_V1.md`.
- Sem alteração em UI, sem dados reais, sem aplicação de migrações no Supabase. Testes de PostgreSQL usam Auth/JWT em fixtures; gateway HTTP usa upstream fixture; integração real, advisors e restore ainda pendentes. Não declarar fases 01, 02 ou 03 concluídas.
- **Testes reexecutados nos arquivos versionados:** PGlite 16/16 fundação, 28/28 núcleo e 19/19 contrato; PostgreSQL nativo 17.12 33/33 núcleo + 20/20 contrato incluindo concorrência; Node HTTP 21/21 no runner (20 subtestes e agregador), com fixture PostgREST.


## CICLO 013 — evidências da homologação gratuita

- Projeto vazio autorizado, migrações versionadas aplicadas; ver mapeamento e testes em [HOMOLOGACAO_AGENDA.md](./HOMOLOGACAO_AGENDA.md).
- RLS habilitada nas 13 tabelas públicas e quatro privadas; advisors de segurança: 4 INFO sobre ausência de políticas nas tabelas privadas (negação intencional), sem alerta de segurança reportado. Advisors de desempenho: 8 INFO de FK sem índice e 7 de índices sem uso (banco recém-criado); revisar após carga representativa.
- 19/19 testes API Node + Auth/PostgREST reais. Gateway gratuito disponível; teste remoto no relatório. Não confundir estes testes com aprovação do ERP completo.
- Revogação de sessão, segregação de duas empresas, concorrência e idempotência testadas. MFA AAL2, proteção contra tentativas de login, restauração de backup, escala, CRUD restante e outros módulos ainda não homologados.
- A função temporária de bootstrap Auth foi desativada substituindo-a por resposta 410, verificada. Sem credenciais/tokens no Git. Os usuários e dados do ambiente são fictícios.
- Adapter Skip e interface continuam pendentes; reauditoria CICLO 012 no PR #5 permanece o registro de divergências do harness e dos validadores. Nenhuma alteração nas telas ou contextos.


## CICLO 016 — aceite funcional da agenda em laboratório real

Corrigidos os bloqueios do PR #5 comentário 7924438081: prefixo Edge preservado, whitelist fixa, payload exato, intenção idempotente, autenticação real, catálogo e listagem por empresa/unidade, status/disponibilidade/conflito, eliminação do fallback demo. Grade exibe 120 min em dois quadros contíguos; sobreposições entre profissionais não ocultam registros. 
Harness 28 casos, 166 asserts aprovadas. Navegador Chromium executou a interface local contra Supabase real via relay HTTPS do executor, sem mocks de API; fluxo completo validado, incluindo 409 e logout. Temporário bootstrap reencerrado em 410. A autenticação integral dos outros módulos e a publicação externa da interface não foram validadas. Sem produção.
