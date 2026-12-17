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
import { CalendarRange, Percent, Plus, Store, Tag } from 'lucide-react'

const today = () => new Date().toISOString().slice(0, 10)
const inDays = (n: number) =>
  new Date(Date.now() + n * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

export const PetShopPromotionsView: React.FC = () => {
  const {
    retailStores,
    retailProducts,
    retailPromotions,
    isMultiStore,
    getActivePromotions,
    currentStore,
    createPromotion,
    togglePromotionActive,
  } = useRetailState()

  const [label, setLabel] = useState('')
  const [scope, setScope] = useState<'loja' | 'rede'>('loja')
  const [storeId, setStoreId] = useState(currentStore.id)
  const [discountPercent, setDiscountPercent] = useState('10')
  const [startsAt, setStartsAt] = useState(inDays(0))
  const [endsAt, setEndsAt] = useState(inDays(30))
  const [selectedProducts, setSelectedProducts] = useState<string[]>([])

  const handleSubmit = () => {
    const discount = Number(discountPercent.replace(',', '.'))
    const res = createPromotion({
      label,
      scope,
      storeId: scope === 'loja' ? storeId : undefined,
      discountPercent: Number.isFinite(discount) ? discount : 0,
      productIds: selectedProducts,
      startsAt,
      endsAt,
    })
    if (res.success) {
      setLabel('')
      setSelectedProducts([])
      setDiscountPercent('10')
    }
  }

  const toggleProduct = (pid: string) =>
    setSelectedProducts((prev) =>
      prev.includes(pid) ? prev.filter((id) => id !== pid) : [...prev, pid],
    )

  const activeForCurrentStore = getActivePromotions(currentStore.id)

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="p-4 rounded-lg border bg-card/60 backdrop-blur-sm shadow-sm">
        <h1 className="text-xl font-semibold tracking-tight text-foreground flex items-center gap-2">
          <Percent className="w-5 h-5 text-muted-foreground" />
          Promoções
        </h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Desconto por período com escopo de loja ou rede — aplicado automaticamente no cupom do
          PDV.
        </p>
      </div>

      <Card className="border shadow-sm">
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Plus className="w-4 h-4 text-muted-foreground" /> Nova Promoção
          </CardTitle>
          <CardDescription className="text-xs">
            Deixe a seleção de produtos vazia para valer para o catálogo inteiro no escopo
            escolhido.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
            <div className="space-y-1 md:col-span-2">
              <Label htmlFor="promo-label" className="text-xs">
                Nome da promoção *
              </Label>
              <Input
                id="promo-label"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className="h-9 text-xs"
                autoComplete="off"
                placeholder="Ex.: Semana do Petisco"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="promo-scope" className="text-xs">
                Escopo
              </Label>
              <Select
                value={scope}
                onValueChange={(v) => setScope(v as 'loja' | 'rede')}
                disabled={!isMultiStore}
              >
                <SelectTrigger id="promo-scope" className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="loja" className="text-xs">
                    Loja
                  </SelectItem>
                  {isMultiStore && (
                    <SelectItem value="rede" className="text-xs">
                      Rede (todas as lojas)
                    </SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>
            {scope === 'loja' && (
              <div className="space-y-1">
                <Label htmlFor="promo-store" className="text-xs">
                  Loja
                </Label>
                <Select value={storeId} onValueChange={setStoreId}>
                  <SelectTrigger id="promo-store" className="h-9 text-xs">
                    <SelectValue />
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
            <div className="space-y-1">
              <Label htmlFor="promo-discount" className="text-xs">
                Desconto (%) *
              </Label>
              <Input
                id="promo-discount"
                inputMode="decimal"
                value={discountPercent}
                onChange={(e) => setDiscountPercent(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="promo-start" className="text-xs">
                Início
              </Label>
              <Input
                id="promo-start"
                type="date"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="promo-end" className="text-xs">
                Fim
              </Label>
              <Input
                id="promo-end"
                type="date"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-xs font-semibold">Produtos em promoção (opcional)</span>
            <div className="flex flex-wrap gap-1.5">
              {retailProducts.map((p) => {
                const selected = selectedProducts.includes(p.id)
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleProduct(p.id)}
                    aria-pressed={selected}
                    className={`px-2 py-1 rounded-full border text-[11px] transition-colors ${
                      selected
                        ? 'border-primary bg-primary/15 text-primary font-semibold'
                        : 'border-border text-muted-foreground hover:bg-muted/40'
                    }`}
                  >
                    {p.sku}
                  </button>
                )
              })}
            </div>
          </div>

          <Button className="text-xs gap-1.5" onClick={handleSubmit} disabled={!label.trim()}>
            <Plus className="w-3.5 h-3.5" /> Criar Promoção
          </Button>
        </CardContent>
      </Card>

      <Card className="border shadow-sm">
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="text-sm font-semibold">Promoções Cadastradas</CardTitle>
          <CardDescription className="text-xs">
            Vigência calculada contra a data de hoje; pausadas não aparecem no PDV.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0 divide-y divide-border/50">
          {retailPromotions.map((p) => {
            const isValidPeriod = p.startsAt <= today() && today() <= p.endsAt
            const isActive = p.active && isValidPeriod
            return (
              <div
                key={p.id}
                className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-semibold text-foreground flex items-center gap-2 flex-wrap">
                    <Tag className="w-3.5 h-3.5 text-muted-foreground" />
                    <span>{p.label}</span>
                    <Badge
                      variant="outline"
                      className="text-[10px] border-amber-500/50 text-amber-400"
                    >
                      -{p.discountPercent}%
                    </Badge>
                    <Badge variant="outline" className="text-[10px] capitalize border-border">
                      {p.scope === 'rede'
                        ? 'rede'
                        : p.storeId
                          ? retailStores.find((s) => s.id === p.storeId)?.name
                          : 'loja'}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-1.5">
                    <CalendarRange className="w-3 h-3" />
                    {p.startsAt} a {p.endsAt} •{' '}
                    {p.productIds.length === 0
                      ? 'catálogo inteiro'
                      : `${p.productIds.length} produto(s)`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    variant="outline"
                    className={`text-[10px] ${
                      isActive
                        ? 'border-emerald-500/50 text-emerald-400'
                        : 'border-border text-muted-foreground'
                    }`}
                  >
                    {isActive ? 'ativa' : p.active ? 'fora do período' : 'pausada'}
                  </Badge>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={() => togglePromotionActive(p.id)}
                  >
                    {p.active ? 'Pausar' : 'Reativar'}
                  </Button>
                </div>
              </div>
            )
          })}
        </CardContent>
      </Card>

      <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
        <Store className="w-3.5 h-3.5" />
        {activeForCurrentStore.length} promoção(ões) vigente(s) agora em {currentStore.name}.
      </div>
    </div>
  )
}
