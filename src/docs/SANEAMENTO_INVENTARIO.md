# Saneamento — inventário de alcançabilidade do frontend

**Referência:** 29/12/2026; branch única `dev/chatgpt`. Árvore Git analisada `2faec8ecb636fbee0142521a22a8a3f88514ae4d` (snapshot do commit remoto `0e64d4b9da7f5f6f1afc41aefc819ccf38f8a6ef`).

## Método e limites

- Inventariados os blobs de HEAD em `src/`, extensões TS/TSX/JS/JSX/MJS/MTS/CTS; `vite-env.d.ts` excluído da contagem de módulos. Documentos, CSS, assets, backend e migrações não são candidatos deste recorte.
- AST do compilador TypeScript: importações, reexportações, importações de tipos e import() literais; resolução de alias `@/`, caminhos relativos, extensões e index.*. Percurso transitivo a partir de `src/main.tsx` e do runner `src/services/agenda/__tests__/run-agenda-tests.ts`.
- Contagem de consumidores: número de módulos fonte distintos com aresta de importação para cada candidato, em todo o grafo (incluindo código legado). Conferência dos imports externos ao frontend em backend/testes/Supabase/configs: o teste de grade importa o módulo ativo `agendaGridLayout.ts`; não é candidato.
- O grafo contém 0 imports locais não resolvidos e 0 chamadas import() não literais. O único módulo com import.meta.glob é `src/lib/sourceSnapshot.ts`, que está fora da árvore ativa e implementa uma exportação deliberada de código-fonte (incluindo documentos). Não tratar o conteúdo raw do glob como código executado.
- Ausência de caminho desde os entrypoints atuais demonstra inatividade nessa arquitetura, não ausência de requisito de produto, nem substituição funcional comprovada. Não eliminar funcionalidades legadas ou o kit completo shadcn/ui exigido pelo AGENTS.md se a equivalência real não foi demonstrada.

| Classe | Módulos | Linhas | Bytes |
|---|---:|---:|---:|
| Alcançáveis por main.tsx | 65 | 17.124 | 601.661 |
| Alcançáveis apenas pelo runner de testes | 2 | 1.350 | 54.066 |
| Candidatos não alcançáveis pelos dois | 111 | 32.228 | 1.203.148 |
| Total | 178 | 50.702 | 1.858.875 |

## Decisões

- **R**: remoção segura por redundância, sem consumidores. O único arquivo assim removido é `src/components/ui/use-toast.ts` (quatro linhas), que reexporta funções já disponibilizadas diretamente por `src/hooks/use-toast.ts`. Busca textual no repositório HEAD não encontrou importadores.
- **K**: preservar o kit de interface documentado; são primitivos shadcn/Radix não montados hoje, mas o contrato do projeto exige kit completo para a evolução e alguns servem às telas legadas. Não entram no frontend ativo pela análise de dependências.
- **L**: preservar código de funcionalidades legadas enquanto não existe prova de paridade com a interface unificada, ou enquanto serve à cadeia de dependências de tais telas. Inclui contextos, dados demonstrativos não carregados pelo entrypoint, componentes, regras, tipos, RH, contratos, vacinas, atendimento, compras, transferências, painel profissional e outros. A rota /demo já redireciona para a interface oficial; não religar os dados demonstrativos nem tratar suas regras como integração real.
- **E**: preservar a exportação de código documentada no AGENTS.md / PROMPT_ESTRUTURA.md. Não restaurar automaticamente o recurso: requer decisão de produto e validação de segurança para evitar exposição de fontes/configurações.

Resultado: **111/111 classificados; 1 removido, 110 preservados**. Preservar não é declarar implementado em produção. Não foram incluídas exclusões em banco, dados reais, permissões, serviços backend nem migrações.

## Manifesto integral (111 candidatos)

| Arquivo | Consumidores no HEAD | Decisão |
|---|---:|:---:|
| `src/components/CompanySwitcher.tsx` | 1 | L |
| `src/components/EmptyState.tsx` | 11 | L |
| `src/components/LoginModal.tsx` | 1 | L |
| `src/components/PrintDocument.tsx` | 1 | L |
| `src/components/pet/PetSegmentSections.tsx` | 1 | L |
| `src/components/professional/PrintClinicalDocument.tsx` | 1 | L |
| `src/components/settings/DocumentTemplateEditor.tsx` | 1 | L |
| `src/components/ui/accordion.tsx` | 0 | K |
| `src/components/ui/alert-dialog.tsx` | 0 | K |
| `src/components/ui/alert.tsx` | 0 | K |
| `src/components/ui/aspect-ratio.tsx` | 0 | K |
| `src/components/ui/avatar.tsx` | 0 | K |
| `src/components/ui/breadcrumb.tsx` | 0 | K |
| `src/components/ui/calendar.tsx` | 0 | K |
| `src/components/ui/carousel.tsx` | 0 | K |
| `src/components/ui/chart.tsx` | 0 | K |
| `src/components/ui/collapsible.tsx` | 0 | K |
| `src/components/ui/command.tsx` | 0 | K |
| `src/components/ui/context-menu.tsx` | 0 | K |
| `src/components/ui/drawer.tsx` | 0 | K |
| `src/components/ui/dropdown-menu.tsx` | 1 | K |
| `src/components/ui/form.tsx` | 0 | K |
| `src/components/ui/hover-card.tsx` | 0 | K |
| `src/components/ui/input-otp.tsx` | 0 | K |
| `src/components/ui/menubar.tsx` | 0 | K |
| `src/components/ui/navigation-menu.tsx` | 0 | K |
| `src/components/ui/pagination.tsx` | 0 | K |
| `src/components/ui/popover.tsx` | 0 | K |
| `src/components/ui/progress.tsx` | 0 | K |
| `src/components/ui/radio-group.tsx` | 0 | K |
| `src/components/ui/resizable.tsx` | 0 | K |
| `src/components/ui/scroll-area.tsx` | 0 | K |
| `src/components/ui/separator.tsx` | 1 | K |
| `src/components/ui/sidebar.tsx` | 0 | K |
| `src/components/ui/skeleton.tsx` | 1 | K |
| `src/components/ui/slider.tsx` | 0 | K |
| `src/components/ui/switch.tsx` | 1 | K |
| `src/components/ui/toggle-group.tsx` | 0 | K |
| `src/components/ui/toggle.tsx` | 1 | K |
| `src/components/ui/use-toast.ts` | 0 | R |
| `src/contexts/AppStateContext.tsx` | 38 | L |
| `src/contexts/ConsultationReminderContext.tsx` | 1 | L |
| `src/contexts/ContractStateContext.tsx` | 1 | L |
| `src/contexts/CrmStateContext.tsx` | 1 | L |
| `src/contexts/LoyaltyStateContext.tsx` | 3 | L |
| `src/contexts/OnlineBookingStateContext.tsx` | 1 | L |
| `src/contexts/PurchaseStateContext.tsx` | 1 | L |
| `src/contexts/RetailStateContext.tsx` | 9 | L |
| `src/contexts/RhStateContext.tsx` | 1 | L |
| `src/contexts/VaccineReminderContext.tsx` | 1 | L |
| `src/data/clinicExtras.ts` | 1 | L |
| `src/data/contractData.ts` | 2 | L |
| `src/data/credentialData.ts` | 1 | L |
| `src/data/demoData.ts` | 8 | L |
| `src/data/financeData.ts` | 1 | L |
| `src/data/hrData.ts` | 2 | L |
| `src/data/loyaltyData.ts` | 1 | L |
| `src/data/onlineBookingData.ts` | 1 | L |
| `src/data/purchaseData.ts` | 1 | L |
| `src/data/retailData.ts` | 2 | L |
| `src/data/vaccineReminderData.ts` | 1 | L |
| `src/lib/accessControl.ts` | 5 | L |
| `src/lib/biCalculations.ts` | 1 | L |
| `src/lib/clinicalRules.ts` | 4 | L |
| `src/lib/companyModules.ts` | 3 | L |
| `src/lib/consultationReminders.ts` | 1 | L |
| `src/lib/loyaltyRules.ts` | 2 | L |
| `src/lib/segmentServices.ts` | 5 | L |
| `src/lib/sourceSnapshot.ts` | 1 | E |
| `src/lib/vaccineReminders.ts` | 1 | L |
| `src/pages/AgendaView.tsx` | 1 | L |
| `src/pages/AgendamentoOnlineView.tsx` | 1 | L |
| `src/pages/AtendimentoClinicoView.tsx` | 1 | L |
| `src/pages/AtendimentoView.tsx` | 1 | L |
| `src/pages/BiView.tsx` | 1 | L |
| `src/pages/ComercialView.tsx` | 1 | L |
| `src/pages/ComprasView.tsx` | 1 | L |
| `src/pages/ConfiguracoesView.tsx` | 1 | L |
| `src/pages/ConsultationReminderView.tsx` | 0 | L |
| `src/pages/ContratosView.tsx` | 1 | L |
| `src/pages/CrmView.tsx` | 1 | L |
| `src/pages/DashboardView.tsx` | 1 | L |
| `src/pages/EquipeView.tsx` | 1 | L |
| `src/pages/EstoqueView.tsx` | 1 | L |
| `src/pages/FinanceiroView.tsx` | 1 | L |
| `src/pages/GestaoAcessosView.tsx` | 1 | L |
| `src/pages/Index.tsx` | 0 | L |
| `src/pages/InternacaoView.tsx` | 1 | L |
| `src/pages/LoyaltyView.tsx` | 0 | L |
| `src/pages/MeuBichuView.tsx` | 1 | L |
| `src/pages/PetShopCatalogView.tsx` | 1 | L |
| `src/pages/PetShopDashboardView.tsx` | 1 | L |
| `src/pages/PetShopOrdersView.tsx` | 1 | L |
| `src/pages/PetShopPdvView.tsx` | 1 | L |
| `src/pages/PetShopPromotionsView.tsx` | 1 | L |
| `src/pages/PetShopTransfersView.tsx` | 1 | L |
| `src/pages/ProfessionalPanelView.tsx` | 0 | L |
| `src/pages/ProntuarioClinicoView.tsx` | 2 | L |
| `src/pages/ProntuarioView.tsx` | 0 | L |
| `src/pages/RhView.tsx` | 1 | L |
| `src/pages/TutoresPetsView.tsx` | 1 | L |
| `src/pages/VaccineReminderView.tsx` | 0 | L |
| `src/pages/professional/ProfessionalAreaView.tsx` | 1 | L |
| `src/pages/professional/ProfessionalPanelView.tsx` | 0 | L |
| `src/types/contract.ts` | 5 | L |
| `src/types/finance.ts` | 5 | L |
| `src/types/hr.ts` | 3 | L |
| `src/types/loyalty.ts` | 4 | L |
| `src/types/pix.ts` | 5 | L |
| `src/types/purchase.ts` | 3 | L |
| `src/types/vaccineReminders.ts` | 4 | L |

Os dois módulos exclusivos do harness, `src/services/agenda/__tests__/httpAgendaApi.harness.ts` e `src/services/agenda/__tests__/run-agenda-tests.ts`, foram excluídos da lista de remoção.
