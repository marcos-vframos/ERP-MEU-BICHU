import type { PurchaseOrder, Supplier } from '@/types/purchase'

/* ------------------------------------------------------------------ */
/* Consumo clínico demo (R$) por item de estoque — alimenta Curva ABC  */
/* ------------------------------------------------------------------ */
export const DEMO_CLINIC_CONSUMPTION: Record<string, number> = {
  stk_1: 2355, // Vacina V10: 30 doses × R$ 78,50
  stk_2: 1410, // Antirrábica: 30 doses × R$ 47,00
  stk_3: 1428, // Otomax: 28 bisnagas × R$ 51,00
  stk_4: 1275, // Enrofloxacina: 25 frascos × R$ 51,00
  stk_5: 833, // Soro Ringer: 70 bolsas × R$ 11,90
  stk_6: 270, // Seringas: 180 un × R$ 1,50
  stk_7: 474, // Ração renal: 6 pacotes × R$ 79,00
  stk_8: 900, // Tramadol: 15 frascos × R$ 60,00
  stk_9: 350, // Cateteres: 25 un × R$ 14,00
}

/* ------------------------------------------------------------------ */
/* Fase 3 — Fornecedores demo (clínica + varejo pet)                   */
/* ------------------------------------------------------------------ */

export const DEMO_SUPPLIERS: Supplier[] = [
  {
    id: 'sup_racoes_norte',
    companyId: 'comp_clinica',
    name: 'Rações & Cia Norte Distribuidora',
    cnpj: '12.345.678/0001-90',
    phone: '(11) 3344-1200',
    email: 'vendas@racoesnorte.com.br',
    supplies: ['Rações', 'Petiscos', 'Areia Higiênica'],
    notes: 'Entrega em 2 dias úteis. Frete grátis acima de R$ 800.',
  },
  {
    id: 'sup_farmavet',
    companyId: 'comp_clinica',
    name: 'FarmaVet Distribuidora Hospitalar',
    cnpj: '23.456.789/0001-01',
    phone: '(11) 3555-8080',
    email: 'pedidos@farmavet.com.br',
    supplies: ['Vacinas', 'Medicamentos', 'Insumos hospitalares'],
    notes: 'Distribuidor autorizado; cadeia de frio certificada.',
  },
  {
    id: 'sup_pet_atacadista',
    companyId: 'comp_shopping',
    name: 'Pet Atacadista Paulista',
    cnpj: '34.567.890/0001-23',
    phone: '(11) 3777-4500',
    email: 'comercial@petatacadista.com.br',
    supplies: ['Rações', 'Acessórios', 'Higiene', 'Gatos'],
    notes: 'Atende a rede toda com pedido consolidado por loja.',
  },
  {
    id: 'sup_bairro_distribuidora',
    companyId: 'comp_bairro',
    name: 'Distribuidora Bairro Pet',
    cnpj: '45.678.901/0001-34',
    phone: '(11) 3888-2211',
    email: 'contato@bairropet.com.br',
    supplies: ['Rações', 'Acessórios'],
    notes: 'Pedido mínimo 10 itens; entrega no mesmo dia para o bairro.',
  },
]

/* ------------------------------------------------------------------ */
/* Pedidos de compra iniciais (estado demo)                            */
/* ------------------------------------------------------------------ */

const daysFromNow = (offset: number) => {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return d.toISOString().slice(0, 10)
}

export const DEMO_PURCHASE_ORDERS: PurchaseOrder[] = [
  {
    id: 'po_1001',
    companyId: 'comp_clinica',
    number: 'PC-2025-001',
    supplierId: 'sup_farmavet',
    items: [
      {
        catalogItemId: 'stk_1',
        catalogItemName: 'Vacina V10 Múltipla (Vanguard HTLP 5/CV-L)',
        unit: 'dose',
        quantity: 10,
        unitPrice: 78.5,
      },
      {
        catalogItemId: 'stk_5',
        catalogItemName: 'Soro Ringer Lactato 500mL',
        unit: 'bolsa',
        quantity: 20,
        unitPrice: 11.9,
      },
    ],
    status: 'rascunho',
    createdAt: daysFromNow(-2),
    notes: 'Reposição de vacinas V10 e soros da UTI.',
  },
  {
    id: 'po_1002',
    companyId: 'comp_shopping',
    number: 'PC-2025-002',
    supplierId: 'sup_pet_atacadista',
    items: [
      {
        catalogItemId: 'rprod_racao_grande',
        catalogItemName: 'Ração Super Premium Cães Adultos Raças Grandes 15kg',
        unit: 'UN',
        quantity: 12,
        unitPrice: 243.67,
      },
      {
        catalogItemId: 'rprod_petisco',
        catalogItemName: 'Petisco Mastigável Limpeza Dental 200g',
        unit: 'PCT',
        quantity: 24,
        unitPrice: 17.85,
      },
    ],
    status: 'enviado',
    createdAt: daysFromNow(-4),
    sentAt: daysFromNow(-3),
    notes: 'Pedido consolidado para as 3 lojas (Morumbi recebe primeiro).',
  },
  {
    id: 'po_1003',
    companyId: 'comp_bairro',
    number: 'PC-2025-003',
    supplierId: 'sup_bairro_distribuidora',
    items: [
      {
        catalogItemId: 'rprod_bairro_racao',
        catalogItemName: 'Ração Traditional Cães Adultos 20kg',
        unit: 'UN',
        quantity: 10,
        unitPrice: 111.4,
      },
    ],
    status: 'recebido',
    createdAt: daysFromNow(-12),
    sentAt: daysFromNow(-11),
    receivedAt: daysFromNow(-8),
    notes: 'Recebido e conferido pelo José Carlos.',
  },
]
