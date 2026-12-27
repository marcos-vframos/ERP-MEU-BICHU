# Correção de acesso, agenda e cadastros (27/12/2026)

## Diagnóstico e escopo

- Relato do titular: consulta e cadastro de tutor funcionam; a sessão foi aberta em Clínica Homologação A com perfil reception. O mesmo usuário tem vínculo owner na Meu Bichu World, cuja unidade Meu Bichu Store estava sem serviços/profissionais na leitura autorizada.
- A seleção inicial priorizava a primeira unidade alfabeticamente. Agora prioriza uma unidade owner entre as unidades autorizadas retornadas pelo banco. Sem mudança de perfil, sem liberação de acesso clínico por propriedade, sem alteração de vínculos e sem desativação de conta.
- Menu real recolhível, horizontal rolável no celular, com áreas coerentes com os perfis; acesso evidente ao ERP completo demonstrativo. Mantida a segregação entre dados operacionais e os contexts locais do demo.
- Busca na semana por nome de tutor, animal, profissional ou procedimento; ignora acentos/maiúsculas. Resultados clicáveis sem retirar da grade os agendamentos ocupados. Novo agendamento tem busca por tutor/pet/telefone e invalida a seleção anterior quando o usuário digita outra busca.
- Cadastro operacional de serviços (nome, tipo, preço, duração padrão de 1 a 600 minutos, capacidade de 1 a 200) e profissionais associados a pelo menos um serviço ativo na unidade, com MFA e permissão owner/admin/manager. RPCs atômicas, RLS, segregação por empresa/unidade, repetição idempotente. Não cria login ou concede permissões clínicas. Sem edição/desativação de serviços, reatribuição de vínculos ou configuração de equipamentos nesta entrega. A API da agenda ainda permite um serviço ativo por tipo.
- A criação do agendamento não é receita recebida nem consumo de estoque. No demo, concluir atendimento cria um título a receber; no banco real, o vínculo com o financeiro integral ainda não está disponível. Não simular integração em produção.

## Evidência isolada

- SQL: profissionais 12/12 PGlite e 13/13 PostgreSQL nativo; serviços 6/6 em cada banco. Permissões, AAL1, tenant/unidade, transações, idempotência e agendamento paralelo testados.
- Chromium: quatro cenários de busca/navegação/perfil; cinco de autenticação/MFA; dois de cadastros/financeiro e estoque demo; quatro cenários clínicos demo; cenário de cadastro de staff com SQL isolado, retry pós-resposta perdida e unidade bloqueada; três cenários de serviço→profissional→agenda (HTTP fixture); dois cenários demo de consulta→atendimento→título único a receber, incluindo ausência de título antes de concluir.
- Testes novos: `tests/backend-db/test-staff-registration.mjs`, `tests/backend-db/test-service-catalog.mjs`, `tests/homologation/browser-owner-search.cjs`, `browser-staff-registration.cjs`, `browser-service-staff.cjs` e `browser-demo-appointment-finance.cjs`. Os testes Chromium usam credenciais/sessões sintéticas e transporte interceptado quando autenticados. Não são validação externa do banco real.
- Regressão preexistente: `npm test` em `tests/backend-db` passou integralmente (foundation 16/16; agenda 28/28, contrato 19/19 e ciclo 018 9/9; cadastros 20/20; clínica 13/13; compras 11/11 e revisão 17/17). Oxlint, typecheck app/node, build e diff check verdes; aviso pré-existente de bundle >500 kB.
- Trabalho isolado da branch oficial `dev/chatgpt` e da fase 5 (ciclo 022). Migrações novas não aplicadas; nenhum deploy, alteração de dados, conta ou política remota. Próximo passo: reconciliar com a fase 5, backup, autorização, migrações e publicação no endereço existente, QA real e aceite manual.

Contagem formal inalterada: fases 1 e 2 aceitas (20%); fases 3 e 4 aguardam validação manual; fase 5 em branch separada. O ajuste complementar não é uma fase concluída.
