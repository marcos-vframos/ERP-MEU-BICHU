# Unificação Meu Bichu World — 26/12/2026

- Projeto Supabase ERP-MEU-BICHU `eddsdxfoassauccpzbie`, mesmo banco autorizado. Nenhum novo recurso ou banco.
- Titular: uma conta confirmada com fator TOTP verificado e sessão AAL2 ativa, identificada por vínculo anterior de recepção. Não registrar IDs de autenticação, chave ou códigos.
- Provisionamento aditivo via `deploy/sql/provision-meu-bichu-world.sql` (commit `04a1cbf438235ff6377ebc000bfcf428ca0cd278`): empresa `Meu Bichu World`, segmento inicial `petshop`, unidade `Meu Bichu Store`, um vínculo `owner` restrito à empresa. Leitura remota pós-commit confirma empresa/unidade ativas e exatamente um proprietário com MFA verificado.
- QA: npm ci com `--legacy-peer-deps` conforme Dockerfile; lint estrito, typechecks app/node e build verdes (aviso preexistente de tamanho de bundle). Ensaio SQL revertido antes da aplicação confirmou empresa/unidade/vínculo e leitura RLS com claims AAL2 de sessão existente (não substitui aceite externo autenticado). Nenhum deploy novo, branch de revisão independente, sem merge na main.
- Arquitetura comercial aprovada: World (empresa), Store (varejo), Aesthetic (estética), Care (veterinária), Play (creche/hotel), Academy (adestramento), Go (transporte), Club (benefícios), Work (ERP), Connect (integrações), Meu Bichu (app tutor). Somente World e Store persistidos por enquanto; as demais divisões ainda requerem modelagem e interface real, não são unidades físicas nem empresas jurídicas adicionais.
- Preservadas ambas as entidades fictícias e todos os vínculos anteriores. Titular deve atualizar/reentrar no ERP para verificar o novo vínculo; solicitar aceite antes de limpar fixtures ou remover acessos. Acesso clínico permanece delegado a perfis autorizados, não permissões clínicas automáticas para proprietário.
- Link atual: https://erp-web-homologacao-homologacao.up.railway.app/ . Progressão formal 2/10, fase 3 pendente de aceite clínico, compras não iniciadas.

## Aceite externo do titular — 26/12/2026

Marcos confirmou verbalmente que World e Store aparecem na seleção e que agenda, tutores e animais estão vazios. Leitura SQL independente: World tem 1 unidade, 0 tutores, 0 pets, 0 agendamentos. As duas clínicas de homologação permanecem separadas: A (2 tutores, 2 pets, 10 agendamentos), B (1 tutor, 1 pet, 2 agendamentos). Aceite de acesso proprietário registrado; não equivale a aceite clínico ou conclusão das divisões. Nenhum dado excluído. Antes de eventual limpeza, conferir snapshot imediatamente anterior e relacionar IDs afetados para autorização explícita.
