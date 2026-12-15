import React, { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useAppState } from '@/contexts/AppStateContext'
import { useRetailState } from '@/contexts/RetailStateContext'
import type {
  AbcLine,
  PurchaseOrder,
  PurchaseOrderItem,
  PurchaseStatus,
  ReorderSuggestion,
  Supplier,
} from '@/types/purchase'
import { purchaseOrderTotal } from '@/types/purchase'
import { DEMO_CLINIC_CONSUMPTION, DEMO_SUPPLIERS, DEMO_PURCHASE_ORDERS } from '@/data/purchaseData'
import { classifyAbc } from '@/types/purchase'
import type { StockItem } from '@/types/petErp'

const todayISO = () => new Date().toISOString().slice(0, 10)

const nextOrderNumber = (orders: PurchaseOrder[]) => {
  const maxNum = orders.reduce((acc, o) => {
    const m = o.number.match(/(\d+)$/)
    return m ? Math.max(acc, Number(m[1])) : acc
  }, 0)
  return `PC-2025-${String(maxNum + 1).padStart(3, '0')}`
}

interface PurchaseStateContextValue {
  /** Fornecedores da empresa ativa */
  suppliers: Supplier[]
  /** Pedidos de compra da empresa ativa (mais recentes primeiro) */
  orders: PurchaseOrder[]
  /** Sugestões de recompra (estoque clínico e de lojas abaixo do mínimo) */
  reorderSuggestions: ReorderSuggestion[]
  /** Curva ABC por valor consumido no período demo */
  abcLines: AbcLine[]
  createOrder: (data: {
    supplierId: string
    items: PurchaseOrderItem[]
    notes?: string
  }) => PurchaseOrder | null
  createOrderFromSuggestions: (data: {
    supplierId: string
    suggestions: ReorderSuggestion[]
  }) => PurchaseOrder | null
  sendOrder: (orderId: string) => boolean
  cancelOrder: (orderId: string) => boolean
  receiveOrder: (orderId: string) => boolean
  addSupplier: (data: {
    name: string
    cnpj: string
    phone: string
    email: string
    supplies: string[]
  }) => Supplier | null
  supplierName: (id: string) => string
}

const PurchaseStateContext = createContext<PurchaseStateContextValue | undefined>(undefined)

export const PurchaseStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentCompany, currentUnit, stockItems, adjustStock } = useAppState()
  const {
    retailProducts,
    retailStockEntries,
    retailStores,
    retailSales,
    isMultiStore,
    currentStore,
    addRetailStock,
  } = useRetailStateSafe()

  const companyId = currentCompany.id

  const [suppliers, setSuppliers] = useState<Supplier[]>(DEMO_SUPPLIERS)
  const [orders, setOrders] = useState<PurchaseOrder[]>(DEMO_PURCHASE_ORDERS)

  /* ---------------------------------------------------------------- */
  /* Estoque clínico da empresa ativa                                  */
  /* ---------------------------------------------------------------- */
  const clinicItems = useMemo(
    () => stockItems.filter((s: StockItem) => s.companyId === companyId),
    [stockItems, companyId],
  )

  /* ---------------------------------------------------------------- */
  /* Fornecedores                                                      */
  /* ---------------------------------------------------------------- */
  const companySuppliers = useMemo(
    () => suppliers.filter((s) => s.companyId === companyId),
    [suppliers, companyId],
  )

  const supplierName = useCallback(
    (id: string) => suppliers.find((s) => s.id === id)?.name ?? 'Fornecedor removido',
    [suppliers],
  )

  /* ---------------------------------------------------------------- */
  /* Sugestões de recompra — estoque abaixo do mínimo                  */
  /* ---------------------------------------------------------------- */
  const reorderSuggestions = useMemo<ReorderSuggestion[]>(() => {
    const suggestions: ReorderSuggestion[] = []

    // Clínica: StockItems abaixo do mínimo (por unidade)
    for (const item of clinicItems) {
      if (item.quantity >= item.minQuantity) continue
      const targetLevel = item.minQuantity * 2
      suggestions.push({
        catalogItemId: item.id,
        catalogItemName: item.name,
        locationId: item.unitId ?? currentUnit?.id ?? '',
        locationName: currentUnit?.name ?? 'Unidade principal',
        currentQuantity: item.quantity,
        minQuantity: item.minQuantity,
        suggestedQuantity: Math.max(targetLevel - item.quantity, 1),
        unitPrice: 0,
        unit: item.unit,
        priority:
          item.quantity === 0 || item.quantity < item.minQuantity / 2 ? 'critico' : 'atencao',
      })
    }

    // Varejo: saldo por loja abaixo do mínimo
    if (retailStockEntries.length > 0) {
      const storeName = (storeId: string) =>
        retailStores.find((s) => s.id === storeId)?.name ?? 'Loja'
      for (const entry of retailStockEntries) {
        const product = retailProducts.find((p) => p.id === entry.productId)
        if (!product || entry.quantity >= entry.minQuantity) continue
        const targetLevel = entry.minQuantity * 2
        suggestions.push({
          catalogItemId: product.id,
          catalogItemName: product.name,
          locationId: entry.storeId,
          locationName: storeName(entry.storeId),
          currentQuantity: entry.quantity,
          minQuantity: entry.minQuantity,
          suggestedQuantity: Math.max(targetLevel - entry.quantity, 1),
          unitPrice: product.costPrice,
          unit: product.unit,
          priority:
            entry.quantity === 0 || entry.quantity < entry.minQuantity / 2 ? 'critico' : 'atencao',
        })
      }
    }

    // Prioridade: críticos primeiro, depois maior valor sugerido
    return suggestions.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority === 'critico' ? -1 : 1
      return b.suggestedQuantity * b.unitPrice - a.suggestedQuantity * a.unitPrice
    })
  }, [clinicItems, retailProducts, retailStockEntries, retailStores, currentUnit])

  /* ---------------------------------------------------------------- */
  /* Curva ABC — valor consumido no período demo                       */
  /* ---------------------------------------------------------------- */
  const abcLines = useMemo<AbcLine[]>(() => {
    const values = new Map<string, { label: string; value: number }>()

    // Vendas do PDV (varejo) — itens dos cupons concluídos
    for (const sale of retailSales) {
      if (sale.status !== 'concluida') continue
      for (const item of sale.items) {
        const existing = values.get(item.productId)
        values.set(item.productId, {
          label: item.name,
          value: (existing?.value ?? 0) + item.lineTotal,
        })
      }
    }

    // Consumo clínico: catálogo de consumo demo por item de estoque
    // (valores do período demo em src/data/purchaseData.ts)
    for (const [itemId, value] of Object.entries(DEMO_CLINIC_CONSUMPTION)) {
      const item = stockItems.find((s) => s.id === itemId)
      if (!item || item.companyId !== companyId) continue
      const existing = values.get(itemId)
      values.set(itemId, { label: item.name, value: (existing?.value ?? 0) + value })
    }

    const total = [...values.values()].reduce((acc, v) => acc + v.value, 0)
    const sorted = [...values.entries()]
      .map(([catalogItemId, v]) => ({ catalogItemId, label: v.label, value: v.value }))
      .sort((a, b) => b.value - a.value)

    let cumulative = 0
    return sorted.map((line) => {
      const sharePercent = total > 0 ? (line.value / total) * 100 : 0
      cumulative += sharePercent
      return {
        catalogItemId: line.catalogItemId,
        label: line.label,
        value: Math.round(line.value * 100) / 100,
        sharePercent: Math.round(sharePercent * 10) / 10,
        cumulativePercent: Math.round(cumulative * 10) / 10,
        class: classifyAbc(cumulative),
      }
    })
  }, [retailSales, stockItems, companyId])

  /* ---------------------------------------------------------------- */
  /* Pedidos                                                           */
  /* ---------------------------------------------------------------- */
  const createOrder = useCallback(
    (data: { supplierId: string; items: PurchaseOrderItem[]; notes?: string }) => {
      if (!data.supplierId) {
        toast.error('Selecione o fornecedor do pedido.')
        return null
      }
      if (data.items.length === 0) {
        toast.error('Inclua pelo menos um item no pedido.')
        return null
      }
      const order: PurchaseOrder = {
        id: `po_${Date.now()}`,
        companyId,
        number: nextOrderNumber(orders),
        supplierId: data.supplierId,
        items: data.items,
        status: 'rascunho',
        createdAt: todayISO(),
        notes: data.notes,
      }
      setOrders((prev) => [order, ...prev])
      toast.success(`Pedido ${order.number} criado como rascunho.`)
      return order
    },
    [companyId, orders],
  )

  const createOrderFromSuggestions = useCallback(
    (data: { supplierId: string; suggestions: ReorderSuggestion[] }) => {
      if (data.suggestions.length === 0) {
        toast.error('Selecione ao menos uma sugestão para gerar o pedido.')
        return null
      }
      const items: PurchaseOrderItem[] = data.suggestions.map((s) => ({
        catalogItemId: s.catalogItemId,
        catalogItemName: s.catalogItemName,
        unit: s.unit,
        quantity: s.suggestedQuantity,
        unitPrice: s.unitPrice,
      }))
      return createOrder({ supplierId: data.supplierId, items })
    },
    [createOrder],
  )

  const patchOrder = useCallback((orderId: string, patch: Partial<PurchaseOrder>) => {
    setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, ...patch } : o)))
  }, [])

  const sendOrder = useCallback(
    (orderId: string) => {
      const order = orders.find((o) => o.id === orderId)
      if (!order || order.status !== 'rascunho') {
        toast.error('Apenas pedidos em rascunho podem ser enviados.')
        return false
      }
      patchOrder(orderId, { status: 'enviado' as PurchaseStatus, sentAt: todayISO() })
      toast.success(
        `Pedido ${order.number} enviado ao fornecedor ${supplierName(order.supplierId)}.`,
      )
      return true
    },
    [orders, patchOrder, supplierName],
  )

  const cancelOrder = useCallback(
    (orderId: string) => {
      const order = orders.find((o) => o.id === orderId)
      if (!order || (order.status !== 'rascunho' && order.status !== 'enviado')) {
        toast.error('Apenas pedidos em rascunho ou enviados podem ser cancelados.')
        return false
      }
      patchOrder(orderId, { status: 'cancelado' as PurchaseStatus })
      toast.success(`Pedido ${order.number} cancelado.`)
      return true
    },
    [orders, patchOrder],
  )

  /* ---------------------------------------------------------------- */
  /* Receber pedido: entrada de estoque na unidade/loja                */
  /* ---------------------------------------------------------------- */
  const receiveOrder = useCallback(
    (orderId: string) => {
      const order = orders.find((o) => o.id === orderId)
      if (!order || order.status !== 'enviado') {
        toast.error('Apenas pedidos enviados podem ser recebidos.')
        return false
      }

      let clinicOk = 0
      let retailOk = 0
      for (const item of order.items) {
        const isClinicItem = stockItems.some((s) => s.id === item.catalogItemId)
        if (isClinicItem) {
          if (adjustStock(item.catalogItemId, item.quantity)) clinicOk++
        } else {
          // Varejo: entra na loja registrada no item (ou na loja ativa do PDV)
          const storeId = item.locationId ?? currentStore?.id ?? retailStores[0]?.id
          if (storeId && addRetailStock(item.catalogItemId, storeId, item.quantity)) retailOk++
        }
      }

      patchOrder(orderId, { status: 'recebido' as PurchaseStatus, receivedAt: todayISO() })
      toast.success(
        `Pedido ${order.number} recebido: ${brlTot(order)} em ${order.items.length} item(ns) ` +
          `(${clinicOk} de estoque clínico, ${retailOk} de loja) — entradas lançadas.`,
      )
      return true
    },
    [orders, stockItems, adjustStock, addRetailStock, patchOrder],
  )

  /* ---------------------------------------------------------------- */
  /* Fornecedores                                                      */
  /* ---------------------------------------------------------------- */
  const addSupplier = useCallback(
    (data: { name: string; cnpj: string; phone: string; email: string; supplies: string[] }) => {
      if (!data.name.trim()) {
        toast.error('Informe o nome do fornecedor.')
        return null
      }
      const supplier: Supplier = {
        id: `sup_${Date.now()}`,
        companyId,
        name: data.name.trim(),
        cnpj: data.cnpj.trim(),
        phone: data.phone.trim(),
        email: data.email.trim(),
        supplies: data.supplies.filter((s) => s.trim()),
      }
      setSuppliers((prev) => [supplier, ...prev])
      toast.success(`Fornecedor ${supplier.name} cadastrado.`)
      return supplier
    },
    [companyId],
  )

  const value = useMemo<PurchaseStateContextValue>(
    () => ({
      suppliers: companySuppliers,
      orders: orders
        .filter((o) => o.companyId === companyId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      reorderSuggestions,
      abcLines,
      createOrder,
      createOrderFromSuggestions,
      sendOrder,
      cancelOrder,
      receiveOrder,
      addSupplier,
      supplierName,
    }),
    [
      companySuppliers,
      orders,
      companyId,
      reorderSuggestions,
      abcLines,
      createOrder,
      createOrderFromSuggestions,
      sendOrder,
      cancelOrder,
      receiveOrder,
      addSupplier,
      supplierName,
    ],
  )

  return <PurchaseStateContext.Provider value={value}>{children}</PurchaseStateContext.Provider>
}

const brlTot = (order: Pick<PurchaseOrder, 'items'>) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
    purchaseOrderTotal(order),
  )

/** Acesso ao varejo tolerante: se o RetailProvider não estiver montado, devolve vazio */
const useRetailStateSafe = () => {
  try {
    return useRetailState()
  } catch {
    return {
      retailProducts: [],
      retailStockEntries: [],
      retailStores: [],
      retailSales: [],
      isMultiStore: false,
      currentStore: undefined as never,
      addRetailStock: () => false,
    }
  }
}

export const usePurchaseState = () => {
  const ctx = useContext(PurchaseStateContext)
  if (!ctx) throw new Error('usePurchaseState deve ser usado dentro de PurchaseStateProvider')
  return ctx
}
