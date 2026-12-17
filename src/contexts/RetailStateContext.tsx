import React, { createContext, useContext, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useAppState } from '@/contexts/AppStateContext'
import {
  RetailProduct,
  RetailStore,
  RetailStockEntry,
  RetailSale,
  RetailSaleItem,
  RetailTransfer,
  RetailOrder,
  RetailPromotion,
  RetailApiResult,
  RetailPromotionScope,
  RetailSalePaymentMethod,
} from '@/types/petErp'
import { buildPixCopyPasteCode, type PixChargeRecord } from '@/types/pix'
import {
  RETAIL_STORES,
  RETAIL_PRODUCTS,
  RETAIL_STOCK_ENTRIES,
  RETAIL_SALES,
  RETAIL_TRANSFERS,
  RETAIL_ORDERS,
  RETAIL_PROMOTIONS,
} from '@/data/retailData'
import { isMultiStoreRetail } from '@/data/demoData'
import { useLoyaltyState } from '@/contexts/LoyaltyStateContext'

/** Cart de PDV em montagem (antes de fechar a venda) */
export interface RetailCartItem {
  product: RetailProduct
  /** Quantidade em unidades ou kg (venda sob medida) */
  quantity: number
  /** Peso informado no balcão para rações sob medida (kg) */
  weightKg?: number
}

interface RetailStateContextType {
  // Dados de varejo da empresa ativa
  retailStores: RetailStore[]
  retailProducts: RetailProduct[]
  retailStockEntries: RetailStockEntry[]
  retailSales: RetailSale[]
  retailTransfers: RetailTransfer[]
  retailOrders: RetailOrder[]
  retailPromotions: RetailPromotion[]
  /** Cobranças PIX do PDV (simuladas): da empresa ativa, mais recentes primeiro */
  retailPixCharges: PixChargeRecord[]
  registerPixCharge: (charge: PixChargeRecord) => void
  /** Confirma a cobrança PIX: marca confirmado e baixa a receita no Financeiro (idempotente) */
  confirmPixCharge: (saleId: string) => RetailApiResult

  /** Verdadeiro na variante Shopping Pet (multi-loja) */
  isMultiStore: boolean
  /** Loja ativa do PDV (a própria loja no modo loja única) */
  currentStore: RetailStore
  setCurrentStore: (storeId: string) => void

  // Promoções vigentes para a loja/rede (period + escopo)
  getActivePromotions: (storeId: string) => RetailPromotion[]
  /** Melhor promoção aplicável a um produto numa loja (maior % de desconto) */
  getBestPromotion: (productId: string, storeId: string) => RetailPromotion | null

  // PDV
  checkoutSale: (data: {
    storeId: string
    items: RetailCartItem[]
    tutorName?: string
    petName?: string
    /** PIX = cobrança simulada (gateway planejado) — cria registro aguardando→confirmado */
    paymentMethod?: RetailSalePaymentMethod
  }) => RetailApiResult & { saleId?: string; pixCharge?: PixChargeRecord }

  // Transferências entre lojas (só multi-loja)
  createTransfer: (data: {
    fromStoreId: string
    toStoreId: string
    productId: string
    quantity: number
  }) => RetailApiResult
  sendTransfer: (transferId: string) => RetailApiResult
  receiveTransfer: (transferId: string) => RetailApiResult

  // Encomendas
  createOrder: (data: {
    storeId: string
    tutorName: string
    tutorPhone: string
    petName?: string
    productName: string
    quantity: number
    notes?: string
  }) => RetailApiResult
  markOrderArrived: (orderId: string) => RetailApiResult

  // Entrada de estoque por recebimento de pedido de compra (Fase 3)
  addRetailStock: (productId: string, storeId: string, quantity: number) => boolean

  // Promoções
  createPromotion: (data: {
    label: string
    scope: RetailPromotionScope
    storeId?: string
    discountPercent: number
    productIds: string[]
    startsAt: string
    endsAt: string
  }) => RetailApiResult
  togglePromotionActive: (promotionId: string) => RetailApiResult
}

const RetailStateContext = createContext<RetailStateContextType | undefined>(undefined)

const nowStamp = () => new Date().toISOString().slice(0, 16).replace('T', ' ')
const today = () => new Date().toISOString().slice(0, 10)
const brl = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

export const RetailStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    currentCompany,
    currentProfile,
    activeSegments,
    registerSaleRevenue,
    settleFinanceEntry,
  } = useAppState()

  const [allStores] = useState<RetailStore[]>(RETAIL_STORES)
  const [allProducts] = useState<RetailProduct[]>(RETAIL_PRODUCTS)
  const [allStock, setAllStock] = useState<RetailStockEntry[]>(RETAIL_STOCK_ENTRIES)
  const [allSales, setAllSales] = useState<RetailSale[]>(RETAIL_SALES)
  const [allTransfers, setAllTransfers] = useState<RetailTransfer[]>(RETAIL_TRANSFERS)
  const [allOrders, setAllOrders] = useState<RetailOrder[]>(RETAIL_ORDERS)
  const [allPromotions, setAllPromotions] = useState<RetailPromotion[]>(RETAIL_PROMOTIONS)
  const [allPixCharges, setAllPixCharges] = useState<PixChargeRecord[]>([])
  const [activeStoreIdByCompany, setActiveStoreIdByCompany] = useState<Record<string, string>>({})

  const companyId = currentCompany.id
  const isMultiStore = isMultiStoreRetail(companyId) && activeSegments.includes('petshop')

  // FIDELIDADE: pontuação de vendas do PDV (LoyaltyStateProvider não consome varejo — sem ciclo)
  const { scoreSale } = useLoyaltyState()

  // Lojas, produtos e estoque filtrados pela empresa ativa
  const retailStores = useMemo(
    () => allStores.filter((s) => s.companyId === companyId),
    [allStores, companyId],
  )
  const retailProducts = useMemo(
    () => allProducts.filter((p) => p.companyId === companyId),
    [allProducts, companyId],
  )
  const retailStockEntries = useMemo(
    () => allStock.filter((e) => retailStores.some((s) => s.id === e.storeId)),
    [allStock, retailStores],
  )
  const retailSales = useMemo(
    () => allSales.filter((s) => s.companyId === companyId),
    [allSales, companyId],
  )
  const retailTransfers = useMemo(
    () => allTransfers.filter((t) => t.companyId === companyId),
    [allTransfers, companyId],
  )
  const retailOrders = useMemo(
    () => allOrders.filter((o) => o.companyId === companyId),
    [allOrders, companyId],
  )
  const retailPromotions = useMemo(
    () => allPromotions.filter((p) => p.companyId === companyId),
    [allPromotions, companyId],
  )
  const retailPixCharges = useMemo(
    () => allPixCharges.filter((c) => c.companyId === companyId),
    [allPixCharges, companyId],
  )

  // Loja ativa; se a empresa não tem loja cadastrada, cria uma loja implícita
  // (sede única) para o módulo de varejo continuar utilizável sem crashar
  const currentStore: RetailStore = retailStores.find(
    (s) => s.id === activeStoreIdByCompany[companyId],
  ) ??
    retailStores[0] ?? {
      id: `${companyId}__implicit_store`,
      companyId,
      name: 'Sede única',
      address: currentCompany.units[0]?.address ?? '',
    }

  const setCurrentStore = (storeId: string) => {
    if (retailStores.some((s) => s.id === storeId)) {
      setActiveStoreIdByCompany((prev) => ({ ...prev, [companyId]: storeId }))
    }
  }

  // Promoções vigentes (período válido + ativa + escopo casa com a loja)
  const getActivePromotions = (storeId: string): RetailPromotion[] => {
    const d = today()
    return allPromotions.filter(
      (p) =>
        p.companyId === companyId &&
        p.active &&
        p.startsAt <= d &&
        d <= p.endsAt &&
        (p.scope === 'rede' || p.storeId === storeId),
    )
  }

  const getBestPromotion = (productId: string, storeId: string): RetailPromotion | null => {
    const applicable = getActivePromotions(storeId).filter(
      (p) => p.productIds.length === 0 || p.productIds.includes(productId),
    )
    if (applicable.length === 0) return null
    return applicable.reduce((best, p) => (p.discountPercent > best.discountPercent ? p : best))
  }

  const checkoutSale = (data: {
    storeId: string
    items: RetailCartItem[]
    tutorName?: string
    petName?: string
    paymentMethod?: RetailSalePaymentMethod
  }): RetailApiResult & { saleId?: string; pixCharge?: PixChargeRecord } => {
    if (data.items.length === 0) {
      const res = {
        success: false,
        message: 'Carrinho vazio: adicione itens antes de fechar a venda.',
      }
      toast.error(res.message)
      return res
    }

    // Valida saldo por produto/loja antes de aplicar qualquer baixa
    const store = allStores.find((s) => s.id === data.storeId)
    if (!store) {
      const res = { success: false, message: 'Loja não encontrada.' }
      toast.error(res.message)
      return res
    }

    for (const cartItem of data.items) {
      const stockEntry = allStock.find(
        (e) => e.productId === cartItem.product.id && e.storeId === data.storeId,
      )
      if (!stockEntry) {
        const res = {
          success: false,
          message: `Produto ${cartItem.product.name} sem posição de estoque nesta loja.`,
        }
        toast.error(res.message)
        return res
      }
      if (stockEntry.quantity < cartItem.quantity) {
        const res = {
          success: false,
          message: `Saldo insuficiente de ${cartItem.product.name}: há ${stockEntry.quantity}, pedido ${cartItem.quantity}.`,
        }
        toast.error(res.message)
        return res
      }
    }

    const items: RetailSaleItem[] = data.items.map((cartItem) => {
      const promotion = getBestPromotion(cartItem.product.id, data.storeId)
      const discountPercent = promotion?.discountPercent ?? 0
      const unitPrice = cartItem.product.soldByWeight
        ? (cartItem.product.pricePerKg ?? cartItem.product.price)
        : cartItem.product.price
      const quantity = cartItem.product.soldByWeight
        ? (cartItem.weightKg ?? cartItem.quantity)
        : cartItem.quantity
      const gross = unitPrice * quantity
      const lineTotal = Math.round(gross * (1 - discountPercent / 100) * 100) / 100
      return {
        productId: cartItem.product.id,
        sku: cartItem.product.sku,
        name: cartItem.product.name,
        unit: cartItem.product.unit,
        quantity,
        unitPrice,
        soldByWeight: cartItem.product.soldByWeight,
        promotionId: promotion?.id,
        promotionLabel: promotion?.label,
        lineTotal,
      }
    })

    const grossTotal =
      Math.round(items.reduce((acc, i) => acc + i.unitPrice * i.quantity, 0) * 100) / 100
    const total = Math.round(items.reduce((acc, i) => acc + i.lineTotal, 0) * 100) / 100

    const newSale: RetailSale = {
      id: `rsale_${Date.now()}`,
      companyId,
      storeId: data.storeId,
      date: nowStamp(),
      operatorName: currentProfile.name,
      tutorName: data.tutorName,
      petName: data.petName,
      items,
      grossTotal,
      discountTotal: Math.round((grossTotal - total) * 100) / 100,
      total,
      paymentMethod: data.paymentMethod ?? 'dinheiro',
      status: 'concluida',
    }

    // Baixa de estoque por item (unidade ou kg)
    setAllStock((prev) =>
      prev.map((entry) => {
        const soldQty = data.items
          .filter((ci) => ci.product.id === entry.productId)
          .reduce(
            (acc, ci) =>
              acc + (ci.product.soldByWeight ? (ci.weightKg ?? ci.quantity) : ci.quantity),
            0,
          )
        return soldQty > 0 && entry.storeId === data.storeId
          ? { ...entry, quantity: Math.max(0, entry.quantity - soldQty) }
          : entry
      }),
    )

    setAllSales((prev) => [newSale, ...prev])

    // Lançamento automático no Financeiro: receita vinculada à venda (Contas a Receber)
    registerSaleRevenue({
      id: newSale.id,
      companyId: newSale.companyId,
      total: newSale.total,
      operatorName: newSale.operatorName,
      tutorName: newSale.tutorName,
      date: newSale.date,
    })

    // FIDELIDADE: credita pontos ao tutor reconhecido pelo nome (idempotente por ID)
    scoreSale({
      id: newSale.id,
      tutorName: newSale.tutorName,
      total: newSale.total,
      companyId: newSale.companyId,
    })

    // PIX (cobrança SIMULADA — gateway planejado): registro aguardando→confirmado.
    // Conciliação no Financeiro usa a MESMA receita da venda (originId = saleId),
    // então confirmar o PIX não duplica lançamento — só baixa (pago).
    let pixCharge: PixChargeRecord | undefined
    if (data.paymentMethod === 'pix') {
      pixCharge = {
        id: `pix_${newSale.id}`,
        saleId: newSale.id,
        companyId: newSale.companyId,
        storeId: newSale.storeId,
        amount: newSale.total,
        copyPasteCode: buildPixCopyPasteCode(newSale.id, newSale.total),
        status: 'aguardando',
        requestedAt: newSale.date,
      }
      registerPixCharge(pixCharge)
    }

    const promoCount = items.filter((i) => i.promotionId).length
    const methodLabel =
      data.paymentMethod === 'pix' ? ' — PIX: apresente o código copia-e-cola ao tutor' : ''
    toast.success(
      `Venda fechada: ${brl(total)}${promoCount > 0 ? ` (com ${promoCount} item(ns) em promoção)` : ''} — estoque da loja ${store.name} atualizado.${methodLabel}`,
    )
    return {
      success: true,
      message: 'Venda registrada com baixa de estoque.',
      saleId: newSale.id,
      pixCharge,
    }
  }

  // PIX do PDV: cobranças desta sessão (simuladas — baixa no Financeiro via PixStateProvider)
  const registerPixCharge = (charge: PixChargeRecord) => {
    setAllPixCharges((prev) => [charge, ...prev])
  }

  const createTransfer = (data: {
    fromStoreId: string
    toStoreId: string
    productId: string
    quantity: number
  }): RetailApiResult => {
    if (!isMultiStore) {
      const res = { success: false, message: 'Transferências exigem operação multi-loja.' }
      toast.error(res.message)
      return res
    }
    if (data.fromStoreId === data.toStoreId) {
      const res = { success: false, message: 'Origem e destino devem ser lojas diferentes.' }
      toast.error(res.message)
      return res
    }
    if (data.quantity <= 0) {
      const res = { success: false, message: 'Quantidade deve ser maior que zero.' }
      toast.error(res.message)
      return res
    }
    const fromEntry = allStock.find(
      (e) => e.productId === data.productId && e.storeId === data.fromStoreId,
    )
    if (!fromEntry || fromEntry.quantity < data.quantity) {
      const res = {
        success: false,
        message: `Saldo insuficiente na loja de origem (disponível: ${fromEntry?.quantity ?? 0}).`,
      }
      toast.error(res.message)
      return res
    }
    const newTransfer: RetailTransfer = {
      id: `rtrans_${Date.now()}`,
      companyId,
      fromStoreId: data.fromStoreId,
      toStoreId: data.toStoreId,
      productId: data.productId,
      quantity: data.quantity,
      requestedAt: nowStamp(),
      requestedBy: currentProfile.name,
      status: 'solicitada',
    }
    setAllTransfers((prev) => [newTransfer, ...prev])
    toast.success('Transferência solicitada. Próximo passo: enviar da loja de origem.')
    return { success: true, message: 'Transferência criada.' }
  }

  const sendTransfer = (transferId: string): RetailApiResult => {
    const transfer = allTransfers.find((t) => t.id === transferId)
    if (!transfer || transfer.status !== 'solicitada') {
      const res = { success: false, message: 'Transferência não está aguardando envio.' }
      toast.error(res.message)
      return res
    }
    // Saída do estoque da loja de origem
    setAllStock((prev) =>
      prev.map((entry) =>
        entry.productId === transfer.productId && entry.storeId === transfer.fromStoreId
          ? { ...entry, quantity: Math.max(0, entry.quantity - transfer.quantity) }
          : entry,
      ),
    )
    setAllTransfers((prev) =>
      prev.map((t) => (t.id === transferId ? { ...t, status: 'enviada', sentAt: nowStamp() } : t)),
    )
    toast.success('Transferência enviada: estoque saiu da loja de origem.')
    return { success: true, message: 'Transferência enviada.' }
  }

  const receiveTransfer = (transferId: string): RetailApiResult => {
    const transfer = allTransfers.find((t) => t.id === transferId)
    if (!transfer || transfer.status !== 'enviada') {
      const res = {
        success: false,
        message: 'Transferência não está em trânsito para recebimento.',
      }
      toast.error(res.message)
      return res
    }
    // Entrada do estoque na loja de destino
    setAllStock((prev) => {
      const existing = prev.find(
        (e) => e.productId === transfer.productId && e.storeId === transfer.toStoreId,
      )
      if (existing) {
        return prev.map((e) =>
          e.productId === transfer.productId && e.storeId === transfer.toStoreId
            ? { ...e, quantity: e.quantity + transfer.quantity }
            : e,
        )
      }
      return [
        ...prev,
        {
          id: `rstock_${transfer.productId}_${transfer.toStoreId}_${Date.now()}`,
          productId: transfer.productId,
          storeId: transfer.toStoreId,
          quantity: transfer.quantity,
          minQuantity: 6,
        },
      ]
    })
    setAllTransfers((prev) =>
      prev.map((t) =>
        t.id === transferId ? { ...t, status: 'recebida', receivedAt: nowStamp() } : t,
      ),
    )
    toast.success('Transferência recebida: estoque entrou na loja de destino.')
    return { success: true, message: 'Transferência recebida.' }
  }

  const createOrder = (data: {
    storeId: string
    tutorName: string
    tutorPhone: string
    petName?: string
    productName: string
    quantity: number
    notes?: string
  }): RetailApiResult => {
    if (!data.tutorName.trim() || !data.productName.trim() || data.quantity <= 0) {
      const res = { success: false, message: 'Preencha tutor, produto e quantidade da encomenda.' }
      toast.error(res.message)
      return res
    }
    const newOrder: RetailOrder = {
      id: `rencomia_${Date.now()}`,
      companyId,
      storeId: data.storeId,
      tutorName: data.tutorName.trim(),
      tutorPhone: data.tutorPhone,
      petName: data.petName,
      productName: data.productName.trim(),
      quantity: data.quantity,
      notes: data.notes,
      createdAt: nowStamp(),
      status: 'solicitada',
    }
    setAllOrders((prev) => [newOrder, ...prev])
    toast.success(`Encomenda registrada para ${newOrder.tutorName}.`)
    return { success: true, message: 'Encomenda registrada.' }
  }

  const markOrderArrived = (orderId: string): RetailApiResult => {
    const order = allOrders.find((o) => o.id === orderId)
    if (!order || order.status !== 'solicitada') {
      const res = { success: false, message: 'Encomenda já não está aguardando chegada.' }
      toast.error(res.message)
      return res
    }
    setAllOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: 'chegou', arrivedAt: nowStamp() } : o)),
    )
    toast.info(
      `Aviso ao tutor: encomenda de ${order.productName} chegou em ${order.storeId ? allStores.find((s) => s.id === order.storeId)?.name : 'loja'}.`,
    )
    return { success: true, message: 'Encomenda marcada como chegada.' }
  }

  const createPromotion = (data: {
    label: string
    scope: RetailPromotionScope
    storeId?: string
    discountPercent: number
    productIds: string[]
    startsAt: string
    endsAt: string
  }): RetailApiResult => {
    if (!data.label.trim() || data.discountPercent <= 0 || data.discountPercent > 100) {
      const res = { success: false, message: 'Informe nome e desconto entre 1% e 100%.' }
      toast.error(res.message)
      return res
    }
    if (data.scope === 'loja' && !data.storeId) {
      const res = { success: false, message: 'Promoção de loja exige uma loja selecionada.' }
      toast.error(res.message)
      return res
    }
    if (!data.startsAt || !data.endsAt || data.startsAt > data.endsAt) {
      const res = { success: false, message: 'Período inválido: início deve ser anterior ao fim.' }
      toast.error(res.message)
      return res
    }
    const newPromotion: RetailPromotion = {
      id: `rpromo_${Date.now()}`,
      companyId,
      label: data.label.trim(),
      scope: data.scope,
      storeId: data.scope === 'loja' ? data.storeId : undefined,
      discountPercent: data.discountPercent,
      productIds: data.productIds,
      startsAt: data.startsAt,
      endsAt: data.endsAt,
      active: true,
    }
    setAllPromotions((prev) => [newPromotion, ...prev])
    toast.success(`Promoção "${newPromotion.label}" criada e ativa.`)
    return { success: true, message: 'Promoção criada.' }
  }

  // Entrada de estoque (recebimento de pedido de compra) numa loja
  const addRetailStock = (productId: string, storeId: string, quantity: number): boolean => {
    if (quantity <= 0) return false
    setAllStock((prev) => {
      const existing = prev.find((e) => e.productId === productId && e.storeId === storeId)
      if (existing) {
        return prev.map((e) =>
          e.productId === productId && e.storeId === storeId
            ? { ...e, quantity: e.quantity + quantity }
            : e,
        )
      }
      return [
        ...prev,
        {
          id: `rstock_${productId}_${storeId}_${Date.now()}`,
          productId,
          storeId,
          quantity,
          minQuantity: 6,
        },
      ]
    })
    return true
  }

  // Confirmação do PIX no caixa: aguardando → confirmado + baixa da receita da venda
  const confirmPixCharge = (saleId: string): RetailApiResult => {
    const charge = allPixCharges.find((c) => c.saleId === saleId)
    if (!charge) {
      const res = { success: false, message: 'Cobrança PIX não encontrada para esta venda.' }
      toast.error(res.message)
      return res
    }
    if (charge.status === 'confirmado') {
      const res = { success: true, message: 'PIX já estava confirmado (idempotente).' }
      return res
    }
    setAllPixCharges((prev) =>
      prev.map((c) =>
        c.saleId === saleId
          ? {
              ...c,
              status: 'confirmado',
              confirmedAt: nowStamp(),
              confirmedBy: currentProfile.name,
              financeEntryId: `fin_sale_${saleId}`,
            }
          : c,
      ),
    )
    // Conciliação: baixa a receita da venda (a entrada existe — registerSaleRevenue
    // já a criou no fechamento; aqui só muda o status para pago, idempotente)
    settleFinanceEntry(`fin_sale_${saleId}`, {
      paidAt: today(),
      paymentMethod: 'pix',
    })
    toast.success(`PIX confirmado: ${brl(charge.amount)} baixado no Financeiro.`)
    return { success: true, message: 'PIX confirmado e receita conciliada.' }
  }

  const togglePromotionActive = (promotionId: string): RetailApiResult => {
    const promo = allPromotions.find((p) => p.id === promotionId)
    if (!promo) {
      const res = { success: false, message: 'Promoção não encontrada.' }
      toast.error(res.message)
      return res
    }
    setAllPromotions((prev) =>
      prev.map((p) => (p.id === promotionId ? { ...p, active: !p.active } : p)),
    )
    toast.success(`Promoção ${promo.active ? 'pausada' : 'reativada'}.`)
    return { success: true, message: 'Promoção atualizada.' }
  }

  return (
    <RetailStateContext.Provider
      value={{
        retailStores,
        retailProducts,
        retailStockEntries,
        retailSales,
        retailTransfers,
        retailOrders,
        retailPromotions,
        retailPixCharges,
        registerPixCharge,
        confirmPixCharge,
        isMultiStore,
        currentStore,
        setCurrentStore,
        getActivePromotions,
        getBestPromotion,
        checkoutSale,
        createTransfer,
        sendTransfer,
        receiveTransfer,
        createOrder,
        markOrderArrived,
        addRetailStock,
        createPromotion,
        togglePromotionActive,
      }}
    >
      {children}
    </RetailStateContext.Provider>
  )
}

export const useRetailState = () => {
  const context = useContext(RetailStateContext)
  if (!context) {
    throw new Error('useRetailState deve ser usado dentro de um RetailStateProvider')
  }
  return context
}
