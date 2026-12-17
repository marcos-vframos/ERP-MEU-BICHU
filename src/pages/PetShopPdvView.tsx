import React, { useState } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import { useRetailState, RetailCartItem } from '@/contexts/RetailStateContext'
import type { RetailSalePaymentMethod } from '@/types/petErp'
import { buildPixCopyPasteCode, type PixChargeRecord } from '@/types/pix'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  ShoppingBag,
  ShoppingCart,
  Search,
  Plus,
  Trash2,
  CreditCard,
  Percent,
  Weight,
  Store,
  ScanLine,
  Tag,
  QrCode,
  Copy,
  CheckCircle2,
  Clock,
} from 'lucide-react'
import { toast } from 'sonner'

const brl = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

const PdvSection: React.FC = () => {
  const { currentProfile } = useAppState()
  const {
    retailStores,
    retailProducts,
    retailStockEntries,
    isMultiStore,
    currentStore,
    setCurrentStore,
    getBestPromotion,
    checkoutSale,
    confirmPixCharge,
  } = useRetailState()

  const [searchTerm, setSearchTerm] = useState('')
  const [cart, setCart] = useState<RetailCartItem[]>([])
  const [tutorName, setTutorName] = useState('')
  const [petName, setPetName] = useState('')
  /** Peso (kg) digitado por produto vendido sob medida, antes de adicionar ao cupom */
  const [weightInputs, setWeightInputs] = useState<Record<string, string>>({})
  /** Forma de pagamento escolhida no fechamento (PIX = cobrança simulada) */
  const [paymentMethod, setPaymentMethod] = useState<RetailSalePaymentMethod>('dinheiro')
  /** Cobrança PIX da última venda fechada com PIX (aguardando confirmação) */
  const [pixCharge, setPixCharge] = useState<PixChargeRecord | null>(null)
  /** Copia-e-cola já copiado (feedback do botão) */
  const [pixCopied, setPixCopied] = useState(false)
  /** Confirmação PIX em andamento (evita duplo clique) */
  const [pixConfirming, setPixConfirming] = useState(false)

  const filteredProducts = retailProducts.filter(
    (p) =>
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (p.barcode ?? '').includes(searchTerm.trim()),
  )

  const stockOf = (productId: string) =>
    retailStockEntries.find((e) => e.productId === productId && e.storeId === currentStore.id)

  const bestPromotionFor = (productId: string) => getBestPromotion(productId, currentStore.id)

  const handleAddProduct = (productId: string, weightKg?: number) => {
    const product = retailProducts.find((p) => p.id === productId)
    if (!product) return
    const entry = stockOf(productId)
    if (!entry || entry.quantity <= 0) {
      toast.error(`Sem saldo de ${product.name} na loja ${currentStore.name}.`)
      return
    }
    if (product.soldByWeight) {
      const weight = weightKg ?? Number(weightInputs[productId]?.replace(',', '.') ?? NaN)
      if (!Number.isFinite(weight) || weight <= 0) {
        toast.error('Peso inválido: informe o kg apontado na balança.')
        return
      }
      if (weight > entry.quantity) {
        toast.error(`Saldo insuficiente no granel: há ${entry.quantity} kg, pedido ${weight} kg.`)
        return
      }
      setCart((prev) => [...prev, { product, quantity: 1, weightKg: weight }])
      setWeightInputs((prev) => ({ ...prev, [productId]: '' }))
      toast.success(
        `${product.name}: ${weight} kg × ${brl(product.pricePerKg ?? product.price)}/kg = ${brl(
          weight * (product.pricePerKg ?? product.price),
        )}`,
      )
      return
    }
    const existing = cart.find((c) => c.product.id === productId)
    const nextQty = (existing?.quantity ?? 0) + 1
    if (nextQty > entry.quantity) {
      toast.error(`Saldo insuficiente: há ${entry.quantity} ${product.unit} na loja.`)
      return
    }
    setCart((prev) =>
      existing
        ? prev.map((c) => (c.product.id === productId ? { ...c, quantity: nextQty } : c))
        : [...prev, { product, quantity: 1 }],
    )
  }

  const updateWeightInput = (productId: string, value: string) =>
    setWeightInputs((prev) => ({ ...prev, [productId]: value }))

  const handleRemoveItem = (productId: string) =>
    setCart((prev) => prev.filter((c) => c.product.id !== productId))

  const cartLines = cart.map((c) => {
    const promo = getBestPromotion(c.product.id, currentStore.id)
    const discountPercent = promo?.discountPercent ?? 0
    const unitPrice = c.product.soldByWeight
      ? (c.product.pricePerKg ?? c.product.price)
      : c.product.price
    const qty = c.product.soldByWeight ? (c.weightKg ?? c.quantity) : c.quantity
    const gross = unitPrice * qty
    const lineTotal = Math.round(gross * (1 - discountPercent / 100) * 100) / 100
    return { cartItem: c, promo, discountPercent, unitPrice, qty, gross, lineTotal }
  })
  const grossTotal = cartLines.reduce((acc, l) => acc + l.gross, 0)
  const total = cartLines.reduce((acc, l) => acc + l.lineTotal, 0)
  const discountTotal = grossTotal - total

  const handleCheckout = () => {
    const res = checkoutSale({
      storeId: currentStore.id,
      items: cart,
      tutorName: tutorName.trim() || undefined,
      petName: petName.trim() || undefined,
      paymentMethod,
    })
    if (res.success) {
      setCart([])
      setTutorName('')
      setPetName('')
      setPixCopied(false)
      if (res.pixCharge) {
        setPixCharge(res.pixCharge)
      } else {
        setPixCharge(null)
      }
    }
  }

  const handleCopyPixCode = async () => {
    if (!pixCharge) return
    try {
      await navigator.clipboard.writeText(pixCharge.copyPasteCode)
      setPixCopied(true)
      toast.success('Código copia-e-cola copiado para a área de transferência.')
      window.setTimeout(() => setPixCopied(false), 2500)
    } catch {
      toast.error('Não foi possível copiar automaticamente — copie manualmente.')
    }
  }

  const handleConfirmPix = () => {
    if (!pixCharge || pixConfirming) return
    setPixConfirming(true)
    const res = confirmPixCharge(pixCharge.saleId)
    setPixConfirming(false)
    if (res.success) {
      setPixCharge((prev) => (prev ? { ...prev, status: 'confirmado' } : prev))
    }
  }

  return (
    <div className="space-y-4">
      {isMultiStore && (
        <div className="flex items-center gap-2">
          <Label htmlFor="pdv-store" className="text-xs text-muted-foreground gap-1.5">
            <Store className="w-3.5 h-3.5" /> Loja do caixa
          </Label>
          <Select value={currentStore.id} onValueChange={setCurrentStore}>
            <SelectTrigger id="pdv-store" className="w-72 h-9 text-xs">
              <SelectValue placeholder="Selecione a loja" />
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Grade de produtos */}
        <div className="lg:col-span-2 space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-muted-foreground" />
            <Input
              placeholder="Buscar por nome, SKU ou código de barras..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 text-xs h-9"
              aria-label="Buscar produto no catálogo"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filteredProducts.map((prod) => {
              const entry = stockOf(prod.id)
              const promo = bestPromotionFor(prod.id)
              return (
                <Card
                  key={prod.id}
                  className="border shadow-sm flex flex-col justify-between p-3.5"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className="text-[10px] font-mono">
                        {prod.sku}
                      </Badge>
                      {prod.soldByWeight && (
                        <Badge variant="outline" className="text-[10px] gap-1">
                          <Weight className="w-3 h-3" /> por kg
                        </Badge>
                      )}
                    </div>
                    <h3 className="font-semibold text-xs text-foreground line-clamp-2 mt-1">
                      {prod.name}
                    </h3>
                    <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                      <ScanLine className="w-3 h-3" /> {prod.barcode} • {prod.brand}
                    </p>
                  </div>

                  <div className="flex items-center justify-between mt-3 pt-2 border-t border-border/40">
                    <div>
                      <span className="text-sm font-semibold text-foreground tabular-nums">
                        {prod.soldByWeight
                          ? `${brl(prod.pricePerKg ?? prod.price)}/kg`
                          : brl(prod.price)}
                      </span>
                      <span className="block text-[10px] text-muted-foreground">
                        Estoque:{' '}
                        <strong className="text-foreground">
                          {entry ? `${entry.quantity} ${prod.unit}` : 'sem posição'}
                        </strong>
                      </span>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      {promo && (
                        <Badge
                          variant="outline"
                          className="text-[10px] gap-1 border-amber-500/50 text-amber-600 dark:text-amber-400"
                        >
                          <Percent className="w-3 h-3" /> -{promo.discountPercent}% {promo.label}
                        </Badge>
                      )}
                      {prod.soldByWeight && (
                        <div className="flex items-center gap-1.5 mb-1">
                          <Label
                            htmlFor={`peso-${prod.id}`}
                            className="text-[10px] text-muted-foreground gap-1"
                          >
                            <Weight className="w-3 h-3" /> kg:
                          </Label>
                          <Input
                            id={`peso-${prod.id}`}
                            type="number"
                            min="0.01"
                            step="0.01"
                            inputMode="decimal"
                            value={weightInputs[prod.id] ?? ''}
                            onChange={(e) => updateWeightInput(prod.id, e.target.value)}
                            placeholder="0,00"
                            className="h-7 w-20 text-xs"
                          />
                        </div>
                      )}
                      <Button
                        size="sm"
                        className="h-7 text-xs gap-1"
                        onClick={() => handleAddProduct(prod.id)}
                      >
                        <Plus className="w-3.5 h-3.5" />{' '}
                        {prod.soldByWeight ? 'Vender por kg' : 'Adicionar'}
                      </Button>
                    </div>
                  </div>
                </Card>
              )
            })}
            {filteredProducts.length === 0 && (
              <p className="text-xs text-muted-foreground col-span-2 py-6 text-center">
                Nenhum produto encontrado para "{searchTerm}".
              </p>
            )}
          </div>
        </div>

        {/* Cupom do PDV */}
        <Card className="border shadow-sm h-fit">
          <CardHeader className="pb-3 border-b border-border/50 bg-muted/20">
            <CardTitle className="text-sm font-semibold flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <ShoppingCart className="w-4 h-4 text-muted-foreground" /> Cupom
              </span>
              <Badge variant="secondary" className="text-xs">
                {cart.length} itens
              </Badge>
            </CardTitle>
            <CardDescription className="text-xs">
              Loja: {currentStore.name} • Operador: {currentProfile.name}
            </CardDescription>
          </CardHeader>

          <CardContent className="p-4 space-y-4">
            {cartLines.length === 0 ? (
              <div className="text-center py-8 text-xs text-muted-foreground">
                Cupom vazio — adicione produtos do catálogo.
              </div>
            ) : (
              <div className="divide-y divide-border/40 max-h-64 overflow-y-auto pr-1">
                {cartLines.map((line) => (
                  <div
                    key={line.cartItem.product.id}
                    className="py-2 flex items-start justify-between gap-2 text-xs"
                  >
                    <div className="flex-1">
                      <p className="font-medium text-foreground line-clamp-1">
                        {line.cartItem.product.name}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {line.cartItem.product.soldByWeight
                          ? `${line.qty} kg × ${brl(line.unitPrice)}/kg`
                          : `${line.qty}x ${brl(line.unitPrice)}`}
                        {line.promo && (
                          <span className="text-amber-600 dark:text-amber-400">
                            {' '}
                            • -{line.discountPercent}% ({line.promo.label})
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-foreground tabular-nums">
                        {brl(line.lineTotal)}
                      </span>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-6 w-6 text-destructive hover:bg-destructive/10"
                        onClick={() => handleRemoveItem(line.cartItem.product.id)}
                        aria-label={`Remover ${line.cartItem.product.name} do cupom`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <div className="space-y-1">
                <Label htmlFor="pdv-tutor" className="text-xs">
                  Tutor (opcional)
                </Label>
                <Input
                  id="pdv-tutor"
                  value={tutorName}
                  onChange={(e) => setTutorName(e.target.value)}
                  placeholder="Nome do tutor no balcão"
                  className="h-8 text-xs"
                  autoComplete="off"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="pdv-pet" className="text-xs">
                  Pet (opcional)
                </Label>
                <Input
                  id="pdv-pet"
                  value={petName}
                  onChange={(e) => setPetName(e.target.value)}
                  placeholder="Nome do pet"
                  className="h-8 text-xs"
                  autoComplete="off"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-border/60 space-y-2">
              <div className="space-y-1.5">
                <Label className="text-xs">Forma de pagamento</Label>
                <div
                  className="grid grid-cols-3 gap-1.5"
                  role="group"
                  aria-label="Forma de pagamento da venda"
                >
                  {(
                    [
                      { id: 'dinheiro', label: 'Dinheiro' },
                      { id: 'cartao', label: 'Cartão' },
                      { id: 'pix', label: 'PIX' },
                    ] as Array<{ id: RetailSalePaymentMethod; label: string }>
                  ).map((m) => (
                    <Button
                      key={m.id}
                      type="button"
                      size="sm"
                      variant={paymentMethod === m.id ? 'default' : 'outline'}
                      className="h-8 text-xs gap-1"
                      aria-pressed={paymentMethod === m.id}
                      onClick={() => setPaymentMethod(m.id)}
                    >
                      {m.id === 'pix' && <QrCode className="w-3.5 h-3.5" />}
                      {m.label}
                    </Button>
                  ))}
                </div>
                {paymentMethod === 'pix' && (
                  <Badge
                    variant="outline"
                    className="text-[10px] gap-1 border-amber-500/50 text-amber-600 dark:text-amber-400 w-full justify-center"
                  >
                    <Clock className="w-3 h-3" /> Cobrança simulada até integração com gateway
                  </Badge>
                )}
              </div>

              {discountTotal > 0 && (
                <div className="flex justify-between text-xs text-amber-600 dark:text-amber-400">
                  <span className="flex items-center gap-1">
                    <Tag className="w-3 h-3" /> Descontos de promoção:
                  </span>
                  <span>-{brl(discountTotal)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-semibold text-foreground">
                <span>Total da venda:</span>
                <span className="tabular-nums">{brl(total)}</span>
              </div>
              <Button
                className="w-full text-xs font-semibold gap-2"
                disabled={cartLines.length === 0}
                onClick={handleCheckout}
              >
                <CreditCard className="w-4 h-4" /> Fechar venda
              </Button>
              <p className="text-[10px] text-muted-foreground">
                Venda demonstrativa — baixa de estoque e registro em memória, sem transação fiscal
                ou pagamento real.
              </p>

              {/* Cobrança PIX simulada: copia-e-cola + confirmação no caixa */}
              {pixCharge && (
                <div className="rounded-md border border-primary/40 bg-primary/5 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold flex items-center gap-1.5">
                      <QrCode className="w-4 h-4 text-muted-foreground" /> PIX —{' '}
                      <span className="tabular-nums">{brl(pixCharge.amount)}</span>
                    </span>
                    {pixCharge.status === 'confirmado' ? (
                      <Badge className="text-[10px] gap-1 bg-emerald-600 text-white">
                        <CheckCircle2 className="w-3 h-3" /> Confirmado
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px] gap-1">
                        <Clock className="w-3 h-3" /> Aguardando pagamento
                      </Badge>
                    )}
                  </div>
                  <p className="text-[10px] font-mono break-all rounded bg-muted/40 border p-2 text-muted-foreground">
                    {pixCharge.copyPasteCode}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px] gap-1 flex-1"
                      onClick={handleCopyPixCode}
                    >
                      <Copy className="w-3 h-3" />
                      {pixCopied ? 'Copiado!' : 'Copiar código'}
                    </Button>
                    {pixCharge.status === 'aguardando' && (
                      <Button
                        size="sm"
                        className="h-7 text-[11px] gap-1 flex-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                        disabled={pixConfirming}
                        onClick={handleConfirmPix}
                      >
                        <CheckCircle2 className="w-3 h-3" /> Confirmar pagamento
                      </Button>
                    )}
                  </div>
                  <p className="text-[10px] text-muted-foreground">
                    Cobrança simulada — o código é gerado localmente (demo). A confirmação baixa a
                    receita da venda no Financeiro (conciliação PIX), sem duplicar lançamento.
                  </p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export const PetShopPdvView: React.FC = () => (
  <div className="space-y-6 animate-fade-in">
    <div className="p-4 rounded-lg border bg-card/60 backdrop-blur-sm shadow-sm">
      <h1 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
        <ShoppingBag className="w-5 h-5 text-muted-foreground" />
        PDV — Frente de caixa
      </h1>
      <p className="text-xs text-muted-foreground mt-0.5">
        Venda com baixa de estoque por loja, promoções ativas no cupom e ração vendida por kg no
        balcão.
      </p>
    </div>
    <PdvSection />
  </div>
)
