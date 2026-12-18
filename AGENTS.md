# AGENTS.md — Meu Bichu Work

Este repositório é compartilhado pelo proprietário, ChatGPT e Skip. Consulte sempre a [Central de Desenvolvimento Compartilhado (#1)](https://github.com/marcos-vframos/ERP-MEU-BICHU/issues/1) e o [protocolo operacional](docs/central-desenvolvimento/README.md), antes de iniciar uma tarefa.

## Regras obrigatórias

1. Confirme que está no repositório ERP-MEU-BICHU e atualize a referência de `main` antes de criar uma branch. Preserve as alterações existentes.
2. Registre uma issue para cada tarefa com agente, escopo, arquivos/pastas previstos, dependências e critérios de aceite. Consulte as issues e PRs abertos e declare sua reserva antes de editar.
3. Trabalhe em uma branch por tarefa (`dev/chatgpt/<numero>-<slug>` ou `dev/skip/<numero>-<slug>`). Não faça commits diretos em `main`, force-push, resets destrutivos ou alterações fora do escopo. Se a ferramenta não suportar branches, issues ou PRs, informe a limitação e aguarde coordenação humana para trabalho sequencial.
4. Não sobreponha escopos reservados. Coordene contratos de API e migrations entre frontend e backend. Se houver conflito, pause, documente e solicite decisão.
5. Use testes verificáveis. Registre resultados, limitações, passos de validação e reversão no PR. Atualize-se com a base antes da revisão final, sem descartar trabalho alheio.
6. Toda alteração de schema deve ter migração versionada, revisão de permissões/RLS, teste isolado e plano de reversão. Não execute mudanças na produção, merge, deploy ou operações destrutivas sem autorização do proprietário. Não crie infraestrutura que gere custos sem aprovação.
7. Este repositório é público enquanto sua configuração não for alterada. Nunca registre segredos, dados pessoais, prontuários reais, logs sensíveis, tokens ou chaves privadas no GitHub. Use dados fictícios em testes e credenciais em mecanismos seguros.
8. Mantenha a issue atualizada nos marcos INÍCIO, BLOQUEADO, EM REVISÃO e ENTREGA; não encerre uma issue até a validação/integração autorizada. Libere reservas na finalização.
9. O histórico Git, as issues e os PRs são a fonte compartilhada de contexto; instruções do proprietário prevalecem. Não presuma acesso à memória da outra IA.
10. Não incorpore as ferramentas de coordenação ao ERP operacional sem uma solicitação própria.

**Divisão inicial:** ChatGPT — arquitetura, backend, banco, segurança, contratos e testes. Skip — frontend, design, responsividade e uso. Marcos — prioridades, aprovação e resolução de conflitos. Esta divisão é ajustável.

O protocolo não implementa bloqueio técnico, nem impede merge por si só. A governança depende de cumprimento pelas ferramentas, revisão e, quando autorizada, configuração de proteção de branch.
