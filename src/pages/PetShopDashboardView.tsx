import React from 'react'
import { useRetailState } from '@/contexts/RetailStateContext'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  AlertCircle,
  ArrowLeftRight,
  LayoutDashboard,
  ShoppingCart,
  Store,
  TrendingUp,
} from 'lucide-react'

const brl = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

const recentSalesLimit = 8

export const PetShopDashboardView: React.FC<{ onNavigate?: (view: string) => void }> = ({
  onNavigate,
}) => {
  const {
    retailStores,
    retailProducts,
    retailStockEntries,
    retailSales,
    retailTransfers,
    retailOrders,
    isMultiStore,
  } = useRetailState()

  const activeSales = retailSales.filter((s) => s.status === 'concluida')
  const totalRevenue = activeSales.reduce((acc, s) => acc + s.total, 0)
  const totalDiscount = activeSales.reduce((acc, s) => acc + s.discountTotal, 0)
  const itemsSold = activeSales.reduce(
    (acc, s) => acc + s.items.reduce((a, i) => a + i.quantity, 0),
    0,
  )
  const ticket = activeSales.length > 0 ? totalRevenue / activeSales.length : 0

  const revenueByStore = retailStores.map((s) => ({
    store: s,
    revenue: activeSales
      .filter((sale) => sale.storeId === s.id)
      .reduce((acc, sale) => acc + sale.total, 0),
    salesCount: activeSales.filter((sale) => sale.storeId === s.id).length,
  }))
  const maxRevenue = Math.max(1, ...revenueByStore.map((r) => r.revenue))

  const stockByStore = retailStores.map((s) => ({
    store: s,
    skus: retailStockEntries.filter((e) => e.storeId === s.id).length,
    units: retailStockEntries
      .filter((e) => e.storeId === s.id)
      .reduce((acc, e) => acc + e.quantity, 0),
  }))

  const lowStock = retailStockEntries.filter((e) => {
    const product = retailProducts.find((p) => p.id === e.productId)
    return product && e.quantity <= e.minQuantity
  })

  const pendingOrders = retailOrders.filter((o) => o.status === 'solicitada')
  const openTransfers = retailTransfers.filter((t) => t.status !== 'recebida')
  const recentSales = [...activeSales]
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, recentSalesLimit)

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="p-4 rounded-lg border bg-card/60 backdrop-blur-sm shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-foreground flex items-center gap-2">
            <LayoutDashboard className="w-5 h-5 text-muted-foreground" />
            Painel Varejo Pet {isMultiStore ? '— Consolidado Multi-loja' : '— Loja Única'}
          </h1>
          <span className="text-[10px] text-muted-foreground tabular-nums">
            Última atualização{' '}
            {new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
          </span>
        </div>
        <p className="text-xs text-muted-foreground mt-0.5">
          {isMultiStore
            ? 'Vendas, estoque e faturamento consolidados de todas as lojas da rede.'
            : 'Visão geral de vendas, estoque e encomendas da loja.'}
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="border shadow-sm p-4">
          <CardDescription className="text-[11px] flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-muted-foreground" /> Faturamento{' '}
            {isMultiStore ? 'da rede' : ''}
          </CardDescription>
          <CardTitle className="text-lg font-semibold mt-1 tabular-nums">
            {brl(totalRevenue)}
          </CardTitle>
          <p className="text-[10px] text-muted-foreground mt-0.5">
            {activeSales.length} venda(s) • ticket médio {brl(ticket)}
          </p>
        </Card>
        <Card className="border shadow-sm p-4">
          <CardDescription className="text-[11px] flex items-center gap-1.5">
            <ShoppingCart className="w-3.5 h-3.5 text-muted-foreground" /> Itens vendidos
          </CardDescription>
          <CardTitle className="text-lg font-semibold mt-1 tabular-nums">{itemsSold}</CardTitle>
          <p className="text-[10px] text-muted-foreground mt-0.5">
            Descontos concedidos: {brl(totalDiscount)}
          </p>
        </Card>
        <Card className="border shadow-sm p-4">
          <CardDescription className="text-[11px] flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 text-amber-500" /> Alertas de recompra
          </CardDescription>
          <CardTitle className="text-lg font-semibold mt-1 tabular-nums text-amber-500">
            {lowStock.length}
          </CardTitle>
          <p className="text-[10px] text-muted-foreground mt-0.5">SKUs no mínimo ou abaixo</p>
        </Card>
        <Card className="border shadow-sm p-4">
          <CardDescription className="text-[11px] flex items-center gap-1.5">
            {isMultiStore ? (
              <ArrowLeftRight className="w-3.5 h-3.5 text-muted-foreground" />
            ) : (
              <ShoppingCart className="w-3.5 h-3.5 text-muted-foreground" />
            )}
            {isMultiStore ? 'Transferências abertas' : 'Encomendas pendentes'}
          </CardDescription>
          <CardTitle className="text-lg font-semibold mt-1 tabular-nums">
            {isMultiStore ? openTransfers.length : pendingOrders.length}
          </CardTitle>
          <p className="text-[10px] text-muted-foreground mt-0.5">
            {isMultiStore
              ? `${pendingOrders.length} encomenda(s) pendente(s)`
              : 'aguardando chegada do item'}
          </p>
        </Card>
      </div>

      {isMultiStore && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="border shadow-sm">
            <CardHeader className="pb-3 border-b border-border/50">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Store className="w-4 h-4 text-muted-foreground" /> Faturamento por Loja
              </CardTitle>
              <CardDescription className="text-xs">
                Contribuição de cada loja no faturamento consolidado.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 space-y-3">
              {revenueByStore.map((r) => (
                <div key={r.store.id} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-foreground">{r.store.name}</span>
                    <span className="font-semibold text-foreground tabular-nums">
                      {brl(r.revenue)}{' '}
                      <span className="text-[10px] text-muted-foreground">
                        ({r.salesCount} vendas)
                      </span>
                    </span>
                  </div>
                  <div
                    className="h-2 rounded-full bg-muted overflow-hidden"
                    role="img"
                    aria-label={`${r.store.name}: ${brl(r.revenue)}`}
                  >
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${Math.max(4, (r.revenue / maxRevenue) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="border shadow-sm">
            <CardHeader className="pb-3 border-b border-border/50">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Store className="w-4 h-4 text-muted-foreground" /> Estoque por Loja
              </CardTitle>
              <CardDescription className="text-xs">
                SKUs ativos e unidades em saldo em cada loja.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 space-y-2">
              {stockByStore.map((s) => (
                <div key={s.store.id} className="flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground">{s.store.name}</span>
                  <span className="text-muted-foreground">
                    {s.skus} SKUs • <strong className="text-foreground">{s.units} un.</strong>
                  </span>
                </div>
              ))}
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs mt-2"
                onClick={() => onNavigate?.('petshop-transferencias')}
              >
                <ArrowLeftRight className="w-3.5 h-3.5" /> Ir para Transferências
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="border shadow-sm">
          <CardHeader className="pb-3 border-b border-border/50">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-muted-foreground" /> Vendas Recentes
            </CardTitle>
            <CardDescription className="text-xs">
              Últimos cupons fechados {isMultiStore ? 'em todas as lojas' : 'na loja'}.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0 divide-y divide-border/50">
            {recentSales.map((s) => (
              <div key={s.id} className="p-3 flex items-center justify-between text-xs">
                <div>
                  <p className="font-semibold text-foreground">
                    {s.storeId ? s.storeId.replace('store_', '') : ''} • {s.date}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {s.items.length} item(ns)
                    {s.discountTotal > 0 ? ` • desconto ${brl(s.discountTotal)}` : ''}
                    {s.tutorName ? ` • ${s.tutorName}` : ''}
                  </p>
                </div>
                <span className="font-semibold text-foreground tabular-nums">{brl(s.total)}</span>
              </div>
            ))}
            {recentSales.length === 0 && (
              <p className="text-xs text-muted-foreground p-6 text-center">Nenhuma venda ainda.</p>
            )}
          </CardContent>
        </Card>

        <Card className="border shadow-sm">
          <CardHeader className="pb-3 border-b border-border/50">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-500" /> Alertas de Recompra
            </CardTitle>
            <CardDescription className="text-xs">
              Produtos atingindo o estoque mínimo {isMultiStore ? 'por loja' : ''}.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0 divide-y divide-border/50">
            {lowStock.slice(0, 8).map((e) => {
              const product = retailProducts.find((p) => p.id === e.productId)
              return (
                <div key={e.id} className="p-3 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-foreground">{product?.name ?? e.productId}</p>
                    <p className="text-[11px] text-muted-foreground font-mono">{product?.sku}</p>
                  </div>
                  <Badge
                    variant="outline"
                    className="text-[10px] border-amber-500/50 text-amber-500"
                  >
                    {e.quantity}/{e.minQuantity} {product?.unit} • {e.storeId.replace('store_', '')}
                  </Badge>
                </div>
              )
            })}
            {lowStock.length === 0 && (
              <p className="text-xs text-muted-foreground p-6 text-center">
                Nenhum alerta: estoques saudáveis.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
