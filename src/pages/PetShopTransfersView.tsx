import React, { useMemo, useState } from 'react'
import { useRetailState } from '@/contexts/RetailStateContext'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  ArrowLeftRight,
  PackageCheck,
  Send,
  CircleCheck,
  CircleDashed,
  Plus,
  Store,
} from 'lucide-react'

export const PetShopTransfersView: React.FC = () => {
  const {
    retailStores,
    retailProducts,
    retailStockEntries,
    retailTransfers,
    createTransfer,
    sendTransfer,
    receiveTransfer,
  } = useRetailState()

  const [fromStoreId, setFromStoreId] = useState(retailStores[0]?.id ?? '')
  const [toStoreId, setToStoreId] = useState(retailStores[1]?.id ?? retailStores[0]?.id ?? '')
  const [productId, setProductId] = useState('')
  const [quantity, setQuantity] = useState('1')

  const stockOf = (pid: string, sid: string) =>
    retailStockEntries.find((e) => e.productId === pid && e.storeId === sid)

  const selectedProduct = retailProducts.find((p) => p.id === productId)
  const originStock = selectedProduct ? stockOf(selectedProduct.id, fromStoreId) : undefined

  const sortedTransfers = useMemo(
    () => [...retailTransfers].sort((a, b) => (a.requestedAt < b.requestedAt ? 1 : -1)),
    [retailTransfers],
  )

  const storeName = (storeId: string) => retailStores.find((s) => s.id === storeId)?.name ?? storeId

  const handleCreate = () => {
    const qty = Number(quantity.replace(',', '.'))
    if (!Number.isFinite(qty) || qty <= 0) return
    const res = createTransfer({
      fromStoreId,
      toStoreId,
      productId,
      quantity: qty,
    })
    if (res.success) {
      setProductId('')
      setQuantity('1')
    }
  }

  const statusBadge = (status: string) => {
    const map: Record<string, string> = {
      solicitada: 'border-amber-500/50 text-amber-400',
      enviada: 'border-sky-500/50 text-sky-400',
      recebida: 'border-emerald-500/50 text-emerald-400',
      cancelada: 'border-border text-muted-foreground',
    }
    return (
      <Badge
        variant="outline"
        className={`text-[10px] capitalize ${map[status] ?? 'border-border'}`}
      >
        {status}
      </Badge>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="p-4 rounded-lg border bg-card/60 backdrop-blur-sm shadow-sm">
        <h1 className="text-xl font-semibold tracking-tight text-foreground flex items-center gap-2">
          <ArrowLeftRight className="w-5 h-5 text-muted-foreground" />
          Transferências entre Lojas
        </h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Pedido → envio → recebimento: o estoque sai da loja de origem no envio e entra na loja de
          destino no recebimento.
        </p>
      </div>

      <Card className="border shadow-sm">
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Plus className="w-4 h-4 text-muted-foreground" /> Nova Transferência
          </CardTitle>
          <CardDescription className="text-xs">
            Escolha origem, destino, produto e quantidade — validado contra o saldo da origem.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4 grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
          <div className="space-y-1">
            <Label htmlFor="trans-from" className="text-xs">
              Origem
            </Label>
            <Select value={fromStoreId} onValueChange={setFromStoreId}>
              <SelectTrigger id="trans-from" className="h-9 text-xs">
                <SelectValue placeholder="Loja de origem" />
              </SelectTrigger>
              <SelectContent>
                {retailStores.map((s) => (
                  <SelectItem key={s.id} value={s.id} className="text-xs">
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label htmlFor="trans-to" className="text-xs">
              Destino
            </Label>
            <Select value={toStoreId} onValueChange={setToStoreId}>
              <SelectTrigger id="trans-to" className="h-9 text-xs">
                <SelectValue placeholder="Loja de destino" />
              </SelectTrigger>
              <SelectContent>
                {retailStores
                  .filter((s) => s.id !== fromStoreId)
                  .map((s) => (
                    <SelectItem key={s.id} value={s.id} className="text-xs">
                      {s.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label htmlFor="trans-product" className="text-xs">
              Produto
            </Label>
            <Select value={productId} onValueChange={setProductId}>
              <SelectTrigger id="trans-product" className="h-9 text-xs">
                <SelectValue placeholder="Selecione o produto" />
              </SelectTrigger>
              <SelectContent>
                {retailProducts
                  .filter((p) => !p.soldByWeight)
                  .map((p) => (
                    <SelectItem key={p.id} value={p.id} className="text-xs">
                      {p.sku} — {p.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label htmlFor="trans-qty" className="text-xs">
              Quantidade
            </Label>
            <Input
              id="trans-qty"
              inputMode="numeric"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="h-9 text-xs"
              aria-label="Quantidade a transferir"
            />
            {selectedProduct && (
              <p className="text-[10px] text-muted-foreground">
                Saldo na origem:{' '}
                <strong className="text-foreground">{originStock?.quantity ?? 0}</strong>
              </p>
            )}
          </div>

          <Button className="h-9 text-xs gap-1.5" onClick={handleCreate} disabled={!productId}>
            <Plus className="w-3.5 h-3.5" /> Solicitar
          </Button>
        </CardContent>
      </Card>

      <Card className="border shadow-sm">
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="text-sm font-semibold">Transferências da Rede</CardTitle>
          <CardDescription className="text-xs">
            Acompanhe e execute as etapas: enviar (baixa na origem) e receber (entrada no destino).
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0 divide-y divide-border/50">
          {sortedTransfers.map((t) => {
            const product = retailProducts.find((p) => p.id === t.productId)
            return (
              <div
                key={t.id}
                className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-semibold text-foreground flex items-center gap-2 flex-wrap">
                    <span className="font-mono">{t.id}</span>
                    <span>•</span>
                    <span>
                      {storeName(t.fromStoreId)} → {storeName(t.toStoreId)}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {product?.name ?? t.productId} • {t.quantity} {product?.unit ?? 'UN'} •
                    solicitada em {t.requestedAt} por {t.requestedBy}
                    {t.sentAt ? ` • enviada em ${t.sentAt}` : ''}
                    {t.receivedAt ? ` • recebida em ${t.receivedAt}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {statusBadge(t.status)}
                  {t.status === 'solicitada' && (
                    <Button
                      size="sm"
                      className="h-7 text-xs gap-1"
                      onClick={() => sendTransfer(t.id)}
                    >
                      <Send className="w-3 h-3" /> Enviar
                    </Button>
                  )}
                  {t.status === 'enviada' && (
                    <Button
                      size="sm"
                      className="h-7 text-xs gap-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                      onClick={() => receiveTransfer(t.id)}
                    >
                      <PackageCheck className="w-3 h-3" /> Receber
                    </Button>
                  )}
                  {t.status === 'recebida' && (
                    <CircleCheck className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                  )}
                  {t.status === 'solicitada' && (
                    <CircleDashed className="w-4 h-4 text-amber-400" aria-hidden="true" />
                  )}
                </div>
              </div>
            )
          })}
          {sortedTransfers.length === 0 && (
            <p className="text-xs text-muted-foreground p-6 text-center">
              Nenhuma transferência registrada. Solicite a primeira acima.
            </p>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
        <Store className="w-3.5 h-3.5" />
        Lojas da rede: {retailStores.map((s) => s.name).join(' • ')}
      </div>
    </div>
  )
}
