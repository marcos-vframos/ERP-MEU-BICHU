# Central de Desenvolvimento Compartilhado — Meu Bichu Work

## Acessos
- [Painel de coordenação e prioridades (#1)](https://github.com/marcos-vframos/ERP-MEU-BICHU/issues/1)
- [Fila de tarefas (GitHub Issues)](https://github.com/marcos-vframos/ERP-MEU-BICHU/issues)
- [Revisões e entregas (Pull Requests)](https://github.com/marcos-vframos/ERP-MEU-BICHU/pulls)
- [Histórico de branches](https://github.com/marcos-vframos/ERP-MEU-BICHU/branches)
- [Regras de colaboração](../../AGENTS.md)
- [Prompt de integração da Skip](PROMPT-SKIP.md)

O estado atual deve ser registrado nas issues/PRs; este documento descreve o processo, não duplica o status das tarefas. A central é composta por funcionalidades nativas do GitHub e não modifica o ERP nem o banco Supabase.

## Fluxo de desenvolvimento compartilhado

| Etapa | Ação | Evidência |
|---|---|---|
| A fazer | Criar issue com prioridade e critérios de aceite | Issue aberta |
| Em andamento | Conferir main, declarar reserva e criar branch por tarefa | Comentário INÍCIO + branch |
| Bloqueado | Informar dependência, conflito ou limitação | Comentário BLOQUEADO |
| Em revisão | Abrir PR e registrar testes/rollback | PR ligado à issue |
| Aprovado | Proprietário valida explicitamente | Aprovação registrada |
| Concluído | Integrar e publicar somente se autorizado; verificar resultado; liberar reserva | Commit/PR e evidência de teste |

### Modelo de tarefa

```text
Título:
Responsável: ChatGPT / Skip / Marcos
Prioridade: urgente / alta / normal / baixa
Objetivo:
Escopo e arquivos/pastas previstos:
Fora de escopo:
Dependências e contrato frontend/backend:
Critérios de aceite:
Teste e reversão esperados:
```

### Modelo de comentário — início / reserva

```text
INÍCIO
Agente:
Issue:
Branch exclusiva:
Commit-base:
Escopo reservado (arquivos/globs):
Dependências/contratos:
Início (data/hora/fuso):
Revisar reserva até:
```

Leia novamente as issues e os PRs imediatamente antes de modificar. Uma reserva não é uma trava automática. Se duas reservas concorrerem, não trabalhem no trecho compartilhado até alinhamento explícito; não assuma que uma reserva expirada concede permissão de edição.

### Modelo de comentário — entrega

```text
EM REVISÃO / ENTREGA
Agente:
Issue:
PR:
Commit:
Arquivos e mudanças relevantes:
Testes executados e resultados:
Testes não executados / limitações:
Efeito no banco e no deploy:
Plano de reversão:
Reservas liberadas:
Pendências e próximo responsável:
```

## Integração técnica

- O contrato de dados deve evoluir junto com código, migrações e testes; combine mudanças incompatíveis antes de implementar.
- O Supabase é compartilhado: alterações de schema e políticas RLS devem ser planejadas, revisadas e validadas em ambiente isolado antes de produção. Não usar dados reais em laboratório.
- O responsável pela interface pode desenvolver com fixtures fictícias conforme o contrato acordado, sem alterar o banco real.
- Atualizar o status no GitHub não implica que a outra IA recebeu notificação nem que ela pode executar comandos. Cada agente consulta a central no início e antes de integrar.
- Se a Skip só editar a branch principal, suspenda mudanças concorrentes e solicite ao proprietário um fluxo sequencial que preserve revisão e autorização. Não use o modo paralelo no mesmo escopo.

## Limites e boas práticas

Repositório público: não armazenar credenciais ou dados pessoais. Proteção de branch, checks obrigatórios e restrições efetivas de merge dependem de configuração posterior autorizada. A Central não é um aplicativo novo nem uma automação de sincronização entre plataformas.
