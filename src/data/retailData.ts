import {
  RetailStore,
  RetailProduct,
  RetailStockEntry,
  RetailSale,
  RetailSaleItem,
  RetailTransfer,
  RetailOrder,
  RetailPromotion,
} from '@/types/petErp'

/* ------------------------------------------------------------------ */
/* Empresas de varejo: Shopping Pet (multi-loja) + Pet shop de bairro  */
/* ------------------------------------------------------------------ */

export const RETAIL_STORES: RetailStore[] = [
  // Shopping Pet Paulista — grande porte, 3 lojas
  {
    id: 'store_shopping_morumbi',
    companyId: 'comp_shopping',
    name: 'Shopping Pet Paulista — Loja Morumbi',
    address: 'Av. Roque Petroni Jr, 1089 - Morumbi, São Paulo/SP',
  },
  {
    id: 'store_shopping_paulista',
    companyId: 'comp_shopping',
    name: 'Shopping Pet Paulista — Loja Paulista',
    address: 'Av. Paulista, 1900 - Bela Vista, São Paulo/SP',
  },
  {
    id: 'store_shopping_santana',
    companyId: 'comp_shopping',
    name: 'Shopping Pet Paulista — Loja Santana',
    address: 'Rua Voluntários da Pátria, 2100 - Santana, São Paulo/SP',
  },
  // Pet shop de bairro — loja única
  {
    id: 'store_bairro_casa_racao',
    companyId: 'comp_bairro',
    name: 'Casa de Ração do Zé (sede única)',
    address: 'Rua Cotoxó, 315 - Pompeia, São Paulo/SP',
  },
]

export const RETAIL_PRODUCTS: RetailProduct[] = [
  {
    id: 'rprod_racao_grande',
    companyId: 'comp_shopping',
    sku: 'RAC-PREM-CAN-15KG',
    barcode: '7891234560011',
    name: 'Ração Super Premium Cães Adultos Raças Grandes 15kg',
    category: 'Rações',
    brand: 'NutriPet Prime',
    price: 387.35,
    costPrice: 245.0,
    unit: 'UN',
    soldByWeight: false,
  },
  {
    id: 'rprod_racao_media',
    companyId: 'comp_shopping',
    sku: 'RAC-PREM-CAN-10KG',
    barcode: '7891234560028',
    name: 'Ração Premium Especial Cães Adultos Médios 10kg',
    category: 'Rações',
    brand: 'NutriPet Especial',
    price: 217.6,
    costPrice: 132.45,
    unit: 'UN',
    soldByWeight: false,
  },
  {
    id: 'rprod_racao_gato',
    companyId: 'comp_shopping',
    sku: 'RAC-PREM-FEL-75KG',
    barcode: '7891234560035',
    name: 'Ração Super Premium Gatos Castrados 7,5kg',
    category: 'Rações',
    brand: 'BioGato Natural',
    price: 178.25,
    costPrice: 97.6,
    unit: 'UN',
    soldByWeight: false,
  },
  {
    id: 'rprod_racao_sob_medida',
    companyId: 'comp_shopping',
    sku: 'RAC-GRANEL-SOBMED',
    barcode: '7891234560042',
    name: 'Ração Granel Premium (sob medida, por kg)',
    category: 'Rações',
    brand: 'Granel do Pet',
    price: 24.9,
    costPrice: 13.5,
    unit: 'kg',
    soldByWeight: true,
    pricePerKg: 24.9,
  },
  {
    id: 'rprod_petisco',
    companyId: 'comp_shopping',
    sku: 'PET-DENTAL-200G',
    barcode: '7891234560059',
    name: 'Petisco Mastigável Limpeza Dental 200g',
    category: 'Petiscos',
    brand: 'DentalBite',
    price: 34.75,
    costPrice: 17.9,
    unit: 'PCT',
    soldByWeight: false,
  },
  {
    id: 'rprod_areia',
    companyId: 'comp_shopping',
    sku: 'AREIA-BIOD-4KG',
    barcode: '7891234560066',
    name: 'Areia Higiênica Biodegradável 4kg',
    category: 'Gatos',
    brand: 'BioGato Natural',
    price: 59.9,
    costPrice: 32.0,
    unit: 'SC',
    soldByWeight: false,
  },
  {
    id: 'rprod_guia',
    companyId: 'comp_shopping',
    sku: 'GUIA-AMOR-15M',
    barcode: '7891234560073',
    name: 'Guia com Amortecedor 1,5m',
    category: 'Acessórios',
    brand: 'UrbanLeash',
    price: 119.0,
    costPrice: 55.0,
    unit: 'UN',
    soldByWeight: false,
  },
  {
    id: 'rprod_shampoo',
    companyId: 'comp_shopping',
    sku: 'SHAMP-CLOR-500ML',
    barcode: '7891234560080',
    name: 'Shampoo Dermatológico Clorexidina 500ml',
    category: 'Higiene',
    brand: 'DermoVet Care',
    price: 89.5,
    costPrice: 48.0,
    unit: 'FR',
    soldByWeight: false,
  },
  // Catálogo do pet shop de bairro (loja única)
  {
    id: 'rprod_bairro_racao',
    companyId: 'comp_bairro',
    sku: 'RAC-CASA-CAN-20KG',
    barcode: '7899876540019',
    name: 'Ração Traditional Cães Adultos 20kg',
    category: 'Rações',
    brand: 'Nutri Bairro',
    price: 189.9,
    costPrice: 112.0,
    unit: 'UN',
    soldByWeight: false,
  },
  {
    id: 'rprod_bairro_granel',
    companyId: 'comp_bairro',
    sku: 'RAC-CASA-GRANEL',
    barcode: '7899876540026',
    name: 'Ração a Granel da Casa (por kg)',
    category: 'Rações',
    brand: 'Nutri Bairro',
    price: 14.9,
    costPrice: 7.8,
    unit: 'kg',
    soldByWeight: true,
    pricePerKg: 14.9,
  },
  {
    id: 'rprod_bairro_areia',
    companyId: 'comp_bairro',
    sku: 'AREIA-BARRO-12KG',
    barcode: '7899876540033',
    name: 'Areia Higiênica de Barro 12kg',
    category: 'Gatos',
    brand: 'Barro Forte',
    price: 24.9,
    costPrice: 12.5,
    unit: 'SC',
    soldByWeight: false,
  },
  {
    id: 'rprod_bairro_coleira',
    companyId: 'comp_bairro',
    sku: 'COLEIRA-NYLON-M',
    barcode: '7899876540040',
    name: 'Coleira Nylon Tamanho M',
    category: 'Acessórios',
    brand: 'UrbanLeash',
    price: 29.9,
    costPrice: 12.0,
    unit: 'UN',
    soldByWeight: false,
  },
]

const SHOPPING_STORE_IDS = [
  'store_shopping_morumbi',
  'store_shopping_paulista',
  'store_shopping_santana',
] as const

/** Saldo inicial por loja — varia entre as lojas para exercitar alertas de recompra */
export const RETAIL_STOCK_ENTRIES: RetailStockEntry[] = (() => {
  const entries: RetailStockEntry[] = []
  const seedPerStore: Record<string, number> = {
    store_shopping_morumbi: 0,
    store_shopping_paulista: 1,
    store_shopping_santana: 2,
  }
  for (const product of RETAIL_PRODUCTS.filter((p) => p.companyId === 'comp_shopping')) {
    SHOPPING_STORE_IDS.forEach((storeId, index) => {
      const isBulkFood = product.soldByWeight
      const base = isBulkFood ? 40 : 12 + (index % 3) * 6
      const quantity =
        base + seedPerStore[storeId] + (product.sku.includes('15KG') && index === 2 ? -9 : 0)
      entries.push({
        id: `rstock_${product.id}_${storeId}`,
        productId: product.id,
        storeId,
        quantity: Math.max(2, quantity),
        minQuantity: isBulkFood ? 15 : 6,
      })
    })
  }
  // Estoque único do bairro (uma entrada por produto)
  const bairroStoreId = 'store_bairro_casa_racao'
  for (const product of RETAIL_PRODUCTS.filter((p) => p.companyId === 'comp_bairro')) {
    entries.push({
      id: `rstock_${product.id}_${bairroStoreId}`,
      productId: product.id,
      storeId: bairroStoreId,
      quantity: product.soldByWeight ? 60 : 18,
      minQuantity: product.soldByWeight ? 20 : 6,
    })
  }
  return entries
})()

const nowStamp = () => new Date().toISOString().slice(0, 16).replace('T', ' ')
const today = () => new Date().toISOString().slice(0, 10)
const daysFromNow = (offset: number) =>
  new Date(Date.now() + offset * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

const saleItem = (
  product: RetailProduct,
  quantity: number,
  discountPercent = 0,
  promotion?: RetailPromotion,
): RetailSaleItem => {
  const unitPrice = product.soldByWeight ? (product.pricePerKg ?? product.price) : product.price
  const gross = unitPrice * quantity
  const lineTotal = Math.round(gross * (1 - discountPercent / 100) * 100) / 100
  return {
    productId: product.id,
    sku: product.sku,
    name: product.name,
    unit: product.unit,
    quantity,
    unitPrice,
    soldByWeight: product.soldByWeight,
    promotionId: promotion?.id,
    promotionLabel: promotion?.label,
    lineTotal,
  }
}

export const RETAIL_PROMOTIONS: RetailPromotion[] = [
  {
    id: 'rpromo_racao_morumbi',
    companyId: 'comp_shopping',
    label: 'Semana do Petisco — 10%-off rações',
    scope: 'loja',
    storeId: 'store_shopping_morumbi',
    discountPercent: 10,
    productIds: ['rprod_racao_grande', 'rprod_racao_media', 'rprod_racao_gato'],
    startsAt: daysFromNow(-3),
    endsAt: daysFromNow(12),
    active: true,
  },
  {
    id: 'rpromo_rede_granel',
    companyId: 'comp_shopping',
    label: 'Granel em Dobro — 15%-off toda a rede',
    scope: 'rede',
    discountPercent: 15,
    productIds: ['rprod_racao_sob_medida'],
    startsAt: daysFromNow(-1),
    endsAt: daysFromNow(20),
    active: true,
  },
  {
    id: 'rpromo_bairro_petiscos',
    companyId: 'comp_bairro',
    label: 'Petiscos do Bairro — 5%-off areia',
    scope: 'loja',
    storeId: 'store_bairro_casa_racao',
    discountPercent: 5,
    productIds: ['rprod_bairro_areia'],
    startsAt: daysFromNow(-2),
    endsAt: daysFromNow(8),
    active: true,
  },
]

export const RETAIL_SALES: RetailSale[] = [
  {
    id: 'rsale_1001',
    companyId: 'comp_shopping',
    storeId: 'store_shopping_morumbi',
    date: nowStamp(),
    operatorName: 'Carlos Alberto Prado',
    tutorName: 'Patrícia Alvarenga Silva',
    petName: 'Thor',
    items: [saleItem(RETAIL_PRODUCTS[0], 1, 10, RETAIL_PROMOTIONS[0])],
    grossTotal: 387.35,
    discountTotal: 38.74,
    total: 348.61,
    status: 'concluida',
  },
  {
    id: 'rsale_1002',
    companyId: 'comp_shopping',
    storeId: 'store_shopping_paulista',
    date: nowStamp(),
    operatorName: 'Carlos Alberto Prado',
    tutorName: 'Guilherme Toledo Nogueira',
    petName: 'Mel',
    items: [saleItem(RETAIL_PRODUCTS[6], 1), saleItem(RETAIL_PRODUCTS[4], 2)],
    grossTotal: 247.75,
    discountTotal: 0,
    total: 247.75,
    status: 'concluida',
  },
  {
    id: 'rsale_1003',
    companyId: 'comp_shopping',
    storeId: 'store_shopping_santana',
    date: nowStamp(),
    operatorName: 'Rafaela Bonfim',
    tutorName: 'Juliana Beatriz Fontes',
    petName: 'Pipoca',
    items: [saleItem(RETAIL_PRODUCTS[3], 3.2, 15, RETAIL_PROMOTIONS[1])],
    grossTotal: 79.68,
    discountTotal: 11.95,
    total: 67.73,
    status: 'concluida',
  },
  {
    id: 'rsale_1004',
    companyId: 'comp_bairro',
    storeId: 'store_bairro_casa_racao',
    date: nowStamp(),
    operatorName: 'José Carlos Ribeiro',
    tutorName: 'Marcos Antônio Ribeiro',
    items: [saleItem(RETAIL_PRODUCTS[8], 1), saleItem(RETAIL_PRODUCTS[10], 2)],
    grossTotal: 239.7,
    discountTotal: 2.49,
    total: 237.21,
    status: 'concluida',
  },
]

export const RETAIL_TRANSFERS: RetailTransfer[] = [
  {
    id: 'rtrans_2001',
    companyId: 'comp_shopping',
    fromStoreId: 'store_shopping_morumbi',
    toStoreId: 'store_shopping_santana',
    productId: 'rprod_racao_gato',
    quantity: 4,
    requestedAt: nowStamp(),
    requestedBy: 'Carlos Alberto Prado',
    status: 'solicitada',
  },
  {
    id: 'rtrans_2002',
    companyId: 'comp_shopping',
    fromStoreId: 'store_shopping_paulista',
    toStoreId: 'store_shopping_morumbi',
    productId: 'rprod_shampoo',
    quantity: 6,
    requestedAt: nowStamp(),
    requestedBy: 'Rafaela Bonfim',
    sentAt: nowStamp(),
    status: 'enviada',
  },
]

export const RETAIL_ORDERS: RetailOrder[] = [
  {
    id: 'rencomia_3001',
    companyId: 'comp_shopping',
    storeId: 'store_shopping_morumbi',
    tutorName: 'Patrícia Alvarenga Silva',
    tutorPhone: '(11) 98765-4321',
    petName: 'Thor',
    productName: 'Ração Super Premium Cães Adultos Raças Grandes 15kg',
    quantity: 2,
    notes: 'Prefere pegar após as 18h.',
    createdAt: nowStamp(),
    status: 'solicitada',
  },
  {
    id: 'rencomia_3002',
    companyId: 'comp_bairro',
    storeId: 'store_bairro_casa_racao',
    tutorName: 'Marcos Antônio Ribeiro',
    tutorPhone: '(11) 96555-2014',
    productName: 'Ração Traditional Cães Adultos 20kg',
    quantity: 1,
    createdAt: nowStamp(),
    arrivedAt: nowStamp(),
    status: 'chegou',
  },
]

/** Data-base de hoje para promoções vigentes (usada na validação de período) */
export const RETAIL_TODAY = today()

/** Datas de exemplo para o formulário de promoções */
export const RETAIL_DEFAULT_PROMOTION_DATES = {
  startsAt: today(),
  endsAt: daysFromNow(30),
}
