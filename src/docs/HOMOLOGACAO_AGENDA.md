# Homologação real da Agenda v1 — CICLO 013

**21/12/2026 — ambiente isolado, gratuito, autorizado por Marcos.** Não é produção. O ERP-MEU-BICHU (projeto `eddsdxfoassauccpzbie`) foi inventariado vazio antes da aplicação: zero tabelas ERP, usuários Auth, arquivos de Storage e migrações. Nenhum serviço Railway novo, projeto pago ou alteração no Meu Bichu principal/Loyola's.

> **Atualização de 22/12/2026:** a interface foi publicada no projeto Railway isolado
> `erp-meu-bichu-homologacao`, ambiente `homologacao`. Acesso:
> https://erp-web-homologacao-homologacao.up.railway.app/homologacao/agenda. A Edge Function
> `erp-agenda` está na versão 2 e autoriza exatamente essa origem; preflight externo 204
> validado. A produção e a main não foram alteradas.

## Acessos e contrato

- Dashboard: https://supabase.com/dashboard/project/eddsdxfoassauccpzbie
- Health HTTPS: https://eddsdxfoassauccpzbie.supabase.co/functions/v1/erp-agenda/health — HTTP 200 (processo somente, não autenticação/banco).
- Base da API: `https://eddsdxfoassauccpzbie.supabase.co/functions/v1/erp-agenda`. Cinco rotas originais `/v1/agenda/...`; preservar o prefixo ao compor URL. Lista sem Bearer retorna 401.
- Edge Function `erp-agenda` v2 (ID `16613c54-3a64-46ee-9ade-11bc5379c1be`). O gateway encaminha o Bearer original ao PostgREST com chave publishable/anon somente. A verificação de JWT do gateway legado está desativada para permitir health público; **todos os RPCs** validam JWT no PostgREST e sessão/vínculo/permissão no PostgreSQL; sem autenticação própria paralela e sem service_role no gateway. Testes remotos de JWT inválido, usuário anônimo, logout e isolamento passaram. Rotas fixas, limite de corpo 16 KB, timeout de upstream 8 s, no redirects. CORS restrito a localhost:5173, origem Railway oficial e origens HTTPS explicitamente cadastradas via configuração `ERP_AGENDA_ALLOWED_ORIGINS`; sem wildcard.
- Os validadores são compartilhados entre o HTTP Node e Edge em `supabase/functions/_shared/agenda-core.mjs`. No futuro, Railway deve usar checkout da raiz para incluir esse módulo. Código do Edge versionado em `supabase/functions/erp-agenda/`; deployment do gateway somente no projeto acima.
- Provisionamento temporário dos dois usuários fictícios por Supabase Auth Admin API. A função `erp-homolog-bootstrap` foi imediatamente substituída por código inerte que responde 410 (verificado). Nenhuma credencial ou token foi versionado. Em novo ciclo, provisionar ou redefinir via processo administrativo autorizado, sem incorporar senha no frontend.

## Migrações efetivamente aplicadas

| Arquivo versionado | Registro remoto de migração |
| --- | --- |
| 20261221131332_erp_foundation.sql | 20261221163022 |
| 20261221131340_erp_authorization.sql | 20261221163423 |
| 20261221131346_erp_agenda_kernel.sql | 20261221163424 |
| 20261221131354_erp_agenda_api_v1.sql | 20261221163425 |

Os quatro corpos SQL foram conferidos contra os blobs do commit `542cdca65b9caaa6c57441a6275b52e95d2865ad`. A ferramenta de migração Supabase registra timestamp de aplicação separado. **Não usar db push às cegas**; validar o ledger e planejar reconciliação da versão CLI antes de nova aplicação. Não modificar migração já aplicada. A base resultante tem 13 tabelas públicas e 4 privadas com RLS, 5 funções RPC SECURITY INVOKER; funções internas não expostas. Quatro INFO de segurança referentes a tabelas privadas sem policies são negação intencional; 8 INFO de FK sem índice e 7 INFO de índices ainda não utilizados, revisar com volume real. Sem alertas de segurança reportados nesta inspeção; não equivale a auditoria completa.

## Dados para o teste de navegador

Dois conjuntos fictícios, sem dados pessoais. IDs abaixo são UUIDs formados pelo prefixo `a1b2c3d4-0000-4a1b-8c2d-` seguido de número com 12 dígitos; ex.: empresa A = `a1b2c3d4-0000-4a1b-8c2d-000000000010`.

| Entidade | A | B |
| --- | --- | --- |
| Empresa | 10 | 20 |
| Unidade | 11 | 21 |
| Tutor | 301 | 303 |
| Pet | 401 | 403 |
| Profissional | 201 | 211 |
| Serviço (consulta) | 501 | 504 |

Acesso: dois usuários Auth com recepção limitada à respectiva unidade; IDs `aa83eeb0-fd2c-454e-9dd5-e44cb0ea0d41` e `31c42c0c-c323-4de2-bcb9-8d3ab81ea971`. Credenciais fictícias são privadas; nunca inserir em código ou em logs. Serviço consulta, preço R$150,00, duração padrão 60 min e máxima 240 min. Testes nos dias 09 e 10/01/2027; 8 agendamentos persistidos (6 A, 2 B). Navegador deve buscar cadastros autorizados por RLS e usar UUIDs reais, não IDs demo ou dados codificados como fallback.

## Evidências QA

- Lint estrito do lockfile em src/: 146 arquivos, 0 diagnósticos; typecheck app/node e build de produção aprovados. Build mantém aviso de chunk grande (~2,42 MB antes de gzip), pendente de otimização.
- Banco efêmero: fundação 16/16, agenda 28/28, contrato 19/19; PostgreSQL nativo com concorrência 33/33 e contrato 20/20. HTTP Node fixture + Edge handler: 22/22.
- HTTP Node local + Supabase Auth/PostgREST reais: 19/19, em 09/01/2027.
- HTTP Edge remoto + Auth/PostgREST reais: 21/21, em 10/01/2027. Arquivo reproduzível `tests/homologation/live-api-test.mjs`, execução `node tests/homologation/live-api-test.mjs /caminho/privado/auth.json YYYY-MM-DD` somente em data vazia de homologação. Arquivo privado deve conter URL, chave pública e dois usuários fictícios (id/email/password), nunca adicionar ao Git; usar permissões restritas. Teste cria registros e revoga a sessão B; registra apenas resultados, não tokens.

Saída do teste remoto:

```text
PASS Auth real por senha, dois usuários fictícios
PASS anon sem JWT bloqueado HTTP 401
PASS Data API anon negada para tabela e RPC
PASS listagem real empresa A inicialmente vazia
PASS criação 120 min 08h e preço real do catálogo
PASS retry mesma chave, mesmo ID
PASS listagem persistida por PostgREST real
PASS outra empresa não lê e não cria na empresa A
PASS JWT inválido negado no gateway
PASS RLS direta com JWT B: zero registros de A
PASS checkConflito 09:00 retorna reserva existente
PASS disponibilidade 08 e 09 ocupados; 10 e 11 livres
PASS nova reserva sobreposta 409
PASS chave reutilizada para outro payload retorna 409 distinto
PASS duas chamadas concorrentes para mesmo horário: 1 confirma, 1 conflito
PASS duas chamadas concorrentes com mesma chave: mesmo ID
PASS início e conclusão persistidos
PASS CORS preflight real API
PASS CORS rejeita origem desconhecida
PASS revogar sessão real B: mesmo JWT não pode acessar
PASS relogin B real após revogação: criação própria autorizada
TOTAL 21/21; FALHAS 0
```

## Pendências e critérios de entrega da interface

O adapter e telas ainda estão demo: nenhuma versão navegável do ERP ligada ao gateway foi publicada. Na reauditoria anterior o harness frontend executou 128 asserts e teve **20/21 casos** (falha `https-obrigatorio`, esperava 6 fetches e recebeu 3; demais divergências estão na conversa do PR #5). Não se confunde com os 21 testes de integração remota do backend, que passaram. Skip deve corrigir e ligar o adapter a Auth real, apresentar explicitamente modo homologação, carregar cadastros RLS, provar 120 min verticalmente (08h/09h), conflito com mensagem correta, retry seguro, persistência ao recarregar, mudança de status e negação após logout. Usar origem oficial de homologação e solicitar sua inclusão exata no CORS. Manter modo demo separado. Não fingir integração dos outros módulos.

Aprovado exclusivamente o ciclo em homologação: MFA administrativo real, contenção de abuso, backups/restauração testados, índices sob carga, CRUDs restantes, integração da UI, integração financeira/fiscal/Connect, e produção seguem pendentes. Não criar serviço pago. Não publicar ou mesclar na main sem autorização específica.


## CICLO 016 — frontend integrado e verificado em navegador (21/12/2026)

- Fonte frontend: branch dev/chatgpt, rota `/homologacao/agenda`. O endereço externo da Skip ainda não recebeu esta versão. Para reproduzir localmente, configurar VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY com o projeto de homologação (chave pública, jamais service_role), iniciar Vite em localhost:5173 e acessar a rota.
- Teste Chromium real usando relay HTTPS do ambiente de execução (sem respostas mockadas): login de usuário fictício, somente unidade A; disponibilidade e conflito; criação 120 min; medição 105px contra linha 57px, rowspan=2; persistência após recarga; 409 na tentativa duplicada; início/conclusão; logout sem dados remanescentes na tela.
- Harness: 28 casos e 166 asserts aprovados; HTTP Node/Edge fixtures: 22/22. QA lint, typechecks e build aprovados (aviso de chunk grande permanece).
- Conta QA fictícia adicional provisionada por Auth Admin (recepção somente unidade A); senha fora do Git. Bootstrap temporário encerrado, v4 responde 410. Dados de teste preservados; sem dados de clientes.
- A publicação externa e o CORS exato foram concluídos no CICLO 017. Ainda falta o aceite
  manual do proprietário com credencial fictícia e o teste completo de login pelo domínio
  Railway; health público e tela de login, isoladamente, não comprovam autorização de banco.

Reprodução do teste de navegador: instalar Playwright/Chromium em ambiente de QA, com Vite rodando localhost:5173 e chave pública do Supabase configurada, executar `node tests/homologation/browser-agenda.cjs /caminho/privado/qa.json YYYY-MM-DD` (data vazia, conta fictícia restrita à unidade A). JSON privado com url/email/password; nunca versionar. `ERP_QA_CHROMIUM` é opcional para binário específico; `ERP_QA_HTTPS_RELAY=1` permite apenas relay real ao domínio Supabase, para ambiente com restrições de rede; nenhuma resposta simulada. `ERP_QA_SCREENSHOT` define destino opcional da captura.

## CICLO 018 — atualização da agenda publicada (22/12/2026)

- Migrações versionadas: `20261222134001_erp_agenda_registration.sql` → ledger remoto `20261222160133`; `20261222135254_ciclo_018_agenda_edits.sql` → `20261222161913`. Não executar db push automático. Edge `erp-agenda` v3 ativa, mesma origem e autenticação.
- Railway deployment `e5c064ef-4c31-4638-a5a4-fef0db902dcd` SUCCESS, commit `275644117ec76ab6082dc067be9cdaba27108d3a`. Rotas `/` e `/homologacao/agenda` retornam 200; bundle inclui as novas funções e interface. Health 200 não comprova banco; preflight 204 e SQL de inspeção separados.
- Conta teste solicitada criada via Auth signup; confirmação da caixa postal e vínculo de recepção pendentes. Nenhuma senha no repositório. Não confundir publicação com aceite autenticado.

Ciclo 019: arquivo local `20261222182835_ciclo_019_registry.sql` aplicado exclusivamente na homologação como versão remota `20261222183547`. Rota de cadastro: `/homologacao/agenda?area=cadastro`.

Ciclo 020: migração `20261222210906_ciclo_020_clinical.sql` aplicada exclusivamente no Supabase homologação como versão remota `20261222211344`; rota `/homologacao/agenda?area=clinica`, perfil clínico explícito obrigatório.
