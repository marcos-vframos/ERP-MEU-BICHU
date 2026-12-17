import React, { useState } from 'react'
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
import { BellRing, ClipboardList, PackageCheck, Plus, CircleCheck } from 'lucide-react'

export const PetShopOrdersView: React.FC = () => {
  const { retailStores, currentStore, retailOrders, createOrder, markOrderArrived, isMultiStore } =
    useRetailState()

  const [tutorName, setTutorName] = useState('')
  const [tutorPhone, setTutorPhone] = useState('')
  const [petName, setPetName] = useState('')
  const [productName, setProductName] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [storeId, setStoreId] = useState(currentStore.id)
  const [notes, setNotes] = useState('')

  const pending = retailOrders.filter((o) => o.status === 'solicitada')
  const arrived = retailOrders.filter((o) => o.status !== 'solicitada')

  const handleSubmit = () => {
    const qty = Number(quantity.replace(',', '.'))
    const res = createOrder({
      storeId: isMultiStore ? storeId : currentStore.id,
      tutorName,
      tutorPhone,
      petName: petName.trim() || undefined,
      productName,
      quantity: Number.isFinite(qty) ? qty : 0,
      notes: notes.trim() || undefined,
    })
    if (res.success) {
      setTutorName('')
      setTutorPhone('')
      setPetName('')
      setProductName('')
      setQuantity('1')
      setNotes('')
    }
  }

  const storeName = (sid: string) => retailStores.find((s) => s.id === sid)?.name ?? sid

  const renderOrder = (o: (typeof retailOrders)[0]) => (
    <div
      key={o.id}
      className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-2 text-xs"
    >
      <div>
        <div className="font-semibold text-foreground flex items-center gap-2 flex-wrap">
          <span className="font-mono">{o.id}</span>
          <span>•</span>
          <span>{o.tutorName}</span>
          {o.petName && <span className="text-muted-foreground">({o.petName})</span>}
        </div>
        <p className="text-[11px] text-muted-foreground mt-0.5">
          {o.productName} • {o.quantity}x • {storeName(o.storeId)} • {o.tutorPhone}
        </p>
        {o.notes && <p className="text-[11px] text-muted-foreground italic mt-0.5">"{o.notes}"</p>}
      </div>
      <div className="flex items-center gap-2">
        {o.status === 'solicitada' && (
          <Badge variant="outline" className="text-[10px] border-amber-500/50 text-amber-400">
            aguardando
          </Badge>
        )}
        {o.status === 'chegou' && (
          <Badge variant="outline" className="text-[10px] border-sky-500/50 text-sky-400">
            chegou {o.arrivedAt ? `em ${o.arrivedAt}` : ''}
          </Badge>
        )}
        {o.status === 'retirada' && (
          <Badge variant="outline" className="text-[10px] border-emerald-500/50 text-emerald-400">
            retirada
          </Badge>
        )}
        {o.status === 'solicitada' && (
          <Button size="sm" className="h-7 text-xs gap-1" onClick={() => markOrderArrived(o.id)}>
            <PackageCheck className="w-3 h-3" /> Marcar chegada
          </Button>
        )}
        {o.status === 'chegou' && (
          <CircleCheck className="w-4 h-4 text-sky-400" aria-hidden="true" />
        )}
      </div>
    </div>
  )

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="p-4 rounded-lg border bg-card/60 backdrop-blur-sm shadow-sm">
        <h1 className="text-xl font-semibold tracking-tight text-foreground flex items-center gap-2">
          <ClipboardList className="w-5 h-5 text-muted-foreground" />
          Encomendas
        </h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Pedido do tutor por item com aviso quando chegar na loja.
        </p>
      </div>

      {pending.length > 0 && (
        <div className="flex items-center gap-2 p-3 rounded-lg border border-amber-500/40 bg-amber-500/10 text-xs text-amber-300">
          <BellRing className="w-4 h-4 shrink-0" />
          {pending.length} encomenda(s) aguardando chegada — marque "chegada" ao receber o item para
          avisar o tutor.
        </div>
      )}

      <Card className="border shadow-sm">
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Plus className="w-4 h-4 text-muted-foreground" /> Registrar Encomenda
          </CardTitle>
          <CardDescription className="text-xs">
            Item pedido pelo tutor (catálogo ou encomenda especial), com contato para o aviso.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4 grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
          <div className="space-y-1">
            <Label htmlFor="order-tutor" className="text-xs">
              Tutor *
            </Label>
            <Input
              id="order-tutor"
              value={tutorName}
              onChange={(e) => setTutorName(e.target.value)}
              className="h-9 text-xs"
              autoComplete="off"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="order-phone" className="text-xs">
              Telefone *
            </Label>
            <Input
              id="order-phone"
              type="tel"
              value={tutorPhone}
              onChange={(e) => setTutorPhone(e.target.value)}
              className="h-9 text-xs"
              autoComplete="off"
              placeholder="(11) 90000-0000"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="order-pet" className="text-xs">
              Pet
            </Label>
            <Input
              id="order-pet"
              value={petName}
              onChange={(e) => setPetName(e.target.value)}
              className="h-9 text-xs"
              autoComplete="off"
            />
          </div>
          <div className="space-y-1 md:col-span-2">
            <Label htmlFor="order-product" className="text-xs">
              Produto *
            </Label>
            <Input
              id="order-product"
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
              className="h-9 text-xs"
              autoComplete="off"
              placeholder="Ex.: Ração Super Premium 15kg"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="order-qty" className="text-xs">
              Quantidade *
            </Label>
            <Input
              id="order-qty"
              inputMode="numeric"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="h-9 text-xs"
            />
          </div>
          {isMultiStore && (
            <div className="space-y-1">
              <Label htmlFor="order-store" className="text-xs">
                Loja
              </Label>
              <Select value={storeId} onValueChange={setStoreId}>
                <SelectTrigger id="order-store" className="h-9 text-xs">
                  <SelectValue placeholder="Loja" />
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
          )}
          <div className="space-y-1 md:col-span-2">
            <Label htmlFor="order-notes" className="text-xs">
              Observações
            </Label>
            <Input
              id="order-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="h-9 text-xs"
              autoComplete="off"
              placeholder="Ex.: preferência de marca, horário de retirada..."
            />
          </div>
          <Button
            className="h-9 text-xs gap-1.5"
            onClick={handleSubmit}
            disabled={!tutorName.trim() || !productName.trim()}
          >
            <Plus className="w-3.5 h-3.5" /> Registrar
          </Button>
        </CardContent>
      </Card>

      <Card className="border shadow-sm">
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="text-sm font-semibold">Encomendas Ativas</CardTitle>
          <CardDescription className="text-xs">Aguardando chegada do item pedido.</CardDescription>
        </CardHeader>
        <CardContent className="p-0 divide-y divide-border/50">
          {pending.map(renderOrder)}
          {pending.length === 0 && (
            <p className="text-xs text-muted-foreground p-6 text-center">
              Nenhuma encomenda pendente.
            </p>
          )}
        </CardContent>
      </Card>

      <Card className="border shadow-sm">
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="text-sm font-semibold">Histórico</CardTitle>
          <CardDescription className="text-xs">
            Encomendas que já chegaram ou foram retiradas.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0 divide-y divide-border/50">
          {arrived.map(renderOrder)}
          {arrived.length === 0 && (
            <p className="text-xs text-muted-foreground p-6 text-center">
              Nenhuma encomenda no histórico ainda.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
