import React, { useMemo, useState } from 'react'
import { useRetailState } from '@/contexts/RetailStateContext'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Package, Search, AlertCircle, Store, Warehouse } from 'lucide-react'

const brl = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

const StockTable: React.FC<{ storeId?: string; storeName?: string }> = ({ storeId, storeName }) => {
  const { retailProducts, retailStockEntries } = useRetailState()

  const [searchTerm, setSearchTerm] = useState('')

  const rows = useMemo(() => {
    return retailProducts
      .filter((p) => (storeId ? true : p.companyId === p.companyId))
      .map((p) => {
        const entries = retailStockEntries.filter(
          (e) => e.productId === p.id && (storeId ? e.storeId === storeId : true),
        )
        const total = entries.reduce((acc, e) => acc + e.quantity, 0)
        const min = entries.length > 0 ? Math.min(...entries.map((e) => e.minQuantity)) : 0
        return { product: p, entries, total, min }
      })
      .filter((r) => r.entries.length > 0)
      .filter(
        (r) =>
          r.product.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          r.product.sku.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (r.product.barcode ?? '').includes(searchTerm.trim()),
      )
  }, [retailProducts, retailStockEntries, storeId, searchTerm])

  return (
    <Card className="border shadow-sm">
      <CardHeader className="pb-3 border-b border-border/50">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          {storeId ? (
            <Store className="w-4 h-4 text-muted-foreground" />
          ) : (
            <Warehouse className="w-4 h-4 text-muted-foreground" />
          )}
          {storeId ? `Estoque da Loja — ${storeName}` : 'Estoque Consolidado da Rede'}
        </CardTitle>
        <CardDescription className="text-xs">
          {storeId
            ? 'Saldo local da loja selecionada, com alerta de recompra quando atinge o mínimo.'
            : 'Soma do saldo de todas as lojas por SKU — use para planejar transferências e recompra.'}
        </CardDescription>
        <div className="relative mt-2">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-muted-foreground" />
          <Input
            placeholder="Buscar por nome, SKU ou código de barras..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 text-xs h-9"
            aria-label="Buscar produto no estoque"
          />
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-muted/40 text-muted-foreground border-b border-border/60">
              <tr>
                <th className="p-3">SKU</th>
                <th className="p-3">Produto</th>
                <th className="p-3">Cód. Barras</th>
                <th className="p-3">{storeId ? 'Saldo na Loja' : 'Saldo por Loja'}</th>
                <th className="p-3">Mínimo</th>
                <th className="p-3">Preço</th>
                <th className="p-3">Recompra</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {rows.map((row) => (
                <tr key={row.product.id} className="hover:bg-muted/20">
                  <td className="p-3 font-mono text-[11px]">{row.product.sku}</td>
                  <td className="p-3 font-semibold text-foreground">
                    {row.product.name}
                    <span className="block text-[10px] text-muted-foreground font-normal">
                      {row.product.brand} • {row.product.category}
                    </span>
                  </td>
                  <td className="p-3 font-mono text-[11px] text-muted-foreground">
                    {row.product.barcode}
                  </td>
                  <td className="p-3">
                    {storeId ? (
                      <span className="font-semibold tabular-nums text-foreground">
                        {row.total} {row.product.unit}
                      </span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {row.entries.map((e) => (
                          <Badge
                            key={e.id}
                            variant="outline"
                            className="text-[10px] font-mono border-border"
                          >
                            {e.storeId.replace('store_', '')}: {e.quantity}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="p-3 text-muted-foreground">
                    {row.min} {row.product.unit}
                  </td>
                  <td className="p-3 font-semibold tabular-nums text-foreground">
                    {row.product.soldByWeight
                      ? `${brl(row.product.pricePerKg ?? row.product.price)}/kg`
                      : brl(row.product.price)}
                  </td>
                  <td className="p-3">
                    {row.total <= row.min ? (
                      <Badge
                        variant="outline"
                        className="text-[10px] gap-1 border-amber-500/50 text-amber-400"
                      >
                        <AlertCircle className="w-3 h-3" /> Repor
                      </Badge>
                    ) : (
                      <Badge
                        variant="outline"
                        className="text-[10px] border-emerald-500/50 text-emerald-400"
                      >
                        OK
                      </Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && (
          <p className="text-xs text-muted-foreground p-6 text-center">
            Nenhum produto encontrado para "{searchTerm}".
          </p>
        )}
      </CardContent>
    </Card>
  )
}

export const PetShopCatalogView: React.FC = () => {
  const { isMultiStore, currentStore } = useRetailState()
  const { retailStores } = useRetailState()

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="p-4 rounded-lg border bg-card/60 backdrop-blur-sm shadow-sm">
        <h1 className="text-xl font-semibold tracking-tight text-foreground flex items-center gap-2">
          <Package className="w-5 h-5 text-muted-foreground" />
          Catálogo Central & Estoque
        </h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          {isMultiStore
            ? 'SKU único na rede com saldo separado por loja — catálogo central, estoque local.'
            : 'Catálogo com SKU e código de barras e estoque único da loja.'}
        </p>
      </div>

      <Tabs defaultValue="catalogo" className="space-y-4">
        <TabsList className="bg-muted/50 p-1 border border-border">
          <TabsTrigger value="catalogo" className="text-xs gap-1.5">
            <Package className="w-3.5 h-3.5" /> Estoque {isMultiStore ? 'Consolidado' : 'da Loja'}
          </TabsTrigger>
          {isMultiStore && (
            <TabsTrigger value="lojas" className="text-xs gap-1.5">
              <Store className="w-3.5 h-3.5" /> Por Loja
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="catalogo">
          <StockTable
            storeId={isMultiStore ? undefined : currentStore.id}
            storeName={currentStore.name}
          />
        </TabsContent>

        {isMultiStore && (
          <TabsContent value="lojas" className="space-y-4">
            {retailStores.map((s) => (
              <StockTable key={s.id} storeId={s.id} storeName={s.name} />
            ))}
          </TabsContent>
        )}
      </Tabs>
    </div>
  )
}
