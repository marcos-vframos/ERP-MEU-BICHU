import React, { useState } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  ShoppingBag,
  CreditCard,
  Package,
  FileCheck,
  Search,
  ShoppingCart,
  Plus,
  Trash2,
  DollarSign,
  AlertCircle,
  TrendingUp,
} from 'lucide-react'
import { toast } from 'sonner'

export const ComercialView: React.FC = () => {
  const { products, currentCompany, currentProfile } = useAppState()

  const [searchTerm, setSearchTerm] = useState('')
  const [cart, setCart] = useState<
    Array<{ id: string; name: string; price: number; quantity: number }>
  >([])

  // Pedidos e orçamentos simulados
  const [orders] = useState([
    {
      id: 'PED-1029',
      customer: 'Patrícia Alvarenga Silva',
      total: 389.9,
      itemsCount: 1,
      status: 'pago',
      date: '10/05/2025 11:20',
    },
    {
      id: 'PED-1028',
      customer: 'Guilherme Toledo Nogueira',
      total: 249.0,
      itemsCount: 1,
      status: 'faturado',
      date: '10/05/2025 10:45',
    },
    {
      id: 'ORC-201',
      customer: 'Juliana Beatriz Fontes',
      total: 180.0,
      itemsCount: 2,
      status: 'orcamento',
      date: '10/05/2025 09:30',
    },
  ])

  const filteredProducts = products.filter(
    (p) =>
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.category.toLowerCase().includes(searchTerm.toLowerCase()),
  )

  const handleAddToCart = (prod: (typeof products)[0]) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.id === prod.id)
      if (existing) {
        return prev.map((item) =>
          item.id === prod.id ? { ...item, quantity: item.quantity + 1 } : item,
        )
      }
      return [...prev, { id: prod.id, name: prod.name, price: prod.price, quantity: 1 }]
    })
    toast.success(`Adicionado ao PDV: ${prod.name}`)
  }

  const handleRemoveFromCart = (id: string) => {
    setCart((prev) => prev.filter((item) => item.id !== id))
  }

  const cartTotal = cart.reduce((acc, curr) => acc + curr.price * curr.quantity, 0)

  const lastUpdateLabel = new Date().toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  })

  const handleFinishSale = () => {
    if (cart.length === 0) return
    toast.success(
      `Venda de ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
        cartTotal,
      )} registrada no PDV demonstrativo com sucesso!`,
    )
    setCart([])
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-lg border bg-card/60 backdrop-blur-sm shadow-sm">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-muted-foreground" />
            Comercial e PDV
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Ponto de venda com baixa de estoque, orçamentos, pedidos de venda e catálogo
            multissegmento pet.
          </p>
          <p className="text-[10px] text-muted-foreground tabular-nums mt-1">
            Última atualização {lastUpdateLabel}
          </p>
        </div>

        <Badge variant="outline" className="text-xs gap-1.5 py-1">
          <AlertCircle className="w-3.5 h-3.5" />
          Demonstração — sem transações fiscais reais
        </Badge>
      </div>

      <Tabs defaultValue="pdv" className="space-y-4">
        <TabsList className="bg-muted/50 p-1 border border-border">
          <TabsTrigger value="pdv" className="text-xs gap-1.5">
            <ShoppingCart className="w-3.5 h-3.5" />
            PDV Frente de Caixa
          </TabsTrigger>
          <TabsTrigger value="pedidos" className="text-xs gap-1.5">
            <FileCheck className="w-3.5 h-3.5" />
            Pedidos & Orçamentos ({orders.length})
          </TabsTrigger>
          <TabsTrigger value="catalogo" className="text-xs gap-1.5">
            <Package className="w-3.5 h-3.5" />
            Catálogo de Produtos & Estoque ({products.length})
          </TabsTrigger>
        </TabsList>

        {/* Aba PDV */}
        <TabsContent value="pdv" className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Produtos Disponíveis */}
            <div className="lg:col-span-2 space-y-4">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 absolute left-3 top-2.5 text-muted-foreground" />
                  <Input
                    placeholder="Buscar produto por nome, SKU ou categoria..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-9 text-xs h-9"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredProducts.map((prod) => (
                  <Card
                    key={prod.id}
                    className="border shadow-sm flex flex-col justify-between p-3.5"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <Badge variant="outline" className="text-[10px] font-mono">
                          {prod.sku}
                        </Badge>
                        <span className="text-[10px] text-muted-foreground">
                          Estoque:{' '}
                          <strong className="text-foreground">
                            {prod.stock} {prod.unit}
                          </strong>
                        </span>
                      </div>
                      <h3 className="font-semibold text-xs text-foreground line-clamp-2 mt-1">
                        {prod.name}
                      </h3>
                      <p className="text-[11px] text-muted-foreground">
                        {prod.brand} • {prod.category}
                      </p>
                    </div>

                    <div className="flex items-center justify-between mt-3 pt-2 border-t border-border/40">
                      <span className="text-sm font-bold text-foreground">
                        {new Intl.NumberFormat('pt-BR', {
                          style: 'currency',
                          currency: 'BRL',
                        }).format(prod.price)}
                      </span>
                      <Button
                        size="sm"
                        className="h-7 text-xs gap-1 bg-primary hover:bg-primary/90"
                        onClick={() => handleAddToCart(prod)}
                      >
                        <Plus className="w-3.5 h-3.5" /> Adicionar
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            </div>

            {/* Cupom / Carrinho de Venda do PDV */}
            <Card className="border shadow-sm h-fit">
              <CardHeader className="pb-3 border-b border-border/50 bg-muted/20">
                <CardTitle className="text-sm font-semibold flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <ShoppingCart className="w-4 h-4 text-muted-foreground" /> Carrinho do PDV
                  </span>
                  <Badge variant="secondary" className="text-xs">
                    {cart.reduce((acc, curr) => acc + curr.quantity, 0)} itens
                  </Badge>
                </CardTitle>
                <CardDescription className="text-xs">
                  Operador de Caixa: {currentProfile.name}
                </CardDescription>
              </CardHeader>

              <CardContent className="p-4 space-y-4">
                {cart.length === 0 ? (
                  <div className="text-center py-8 text-xs text-muted-foreground">
                    Carrinho vazio. Adicione produtos na lista ao lado.
                  </div>
                ) : (
                  <div className="divide-y divide-border/40 max-h-60 overflow-y-auto pr-1">
                    {cart.map((item) => (
                      <div key={item.id} className="py-2 flex items-center justify-between text-xs">
                        <div className="flex-1 pr-2">
                          <p className="font-medium text-foreground line-clamp-1">{item.name}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {item.quantity}x de{' '}
                            {new Intl.NumberFormat('pt-BR', {
                              style: 'currency',
                              currency: 'BRL',
                            }).format(item.price)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-foreground">
                            {new Intl.NumberFormat('pt-BR', {
                              style: 'currency',
                              currency: 'BRL',
                            }).format(item.price * item.quantity)}
                          </span>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6 text-destructive hover:bg-destructive/10"
                            onClick={() => handleRemoveFromCart(item.id)}
                            aria-label={`Remover ${item.name} do carrinho`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-3 border-t border-border/60 space-y-2">
                  <div className="flex justify-between text-sm font-bold text-foreground tabular-nums">
                    <span>Total da Venda:</span>
                    <span>
                      {new Intl.NumberFormat('pt-BR', {
                        style: 'currency',
                        currency: 'BRL',
                      }).format(cartTotal)}
                    </span>
                  </div>

                  <Button
                    className="w-full text-xs font-semibold gap-2"
                    disabled={cart.length === 0}
                    onClick={handleFinishSale}
                  >
                    <CreditCard className="w-4 h-4" /> Finalizar venda
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Aba Pedidos & Orçamentos */}
        <TabsContent value="pedidos" className="space-y-4">
          <Card className="border shadow-sm">
            <CardHeader className="pb-3 border-b border-border/50">
              <CardTitle className="text-sm font-semibold">Pedidos e Orçamentos Recentes</CardTitle>
              <CardDescription className="text-xs">
                Histórico de ordens de serviço e vendas emitidas na unidade
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0 divide-y divide-border/50">
              {orders.map((ord) => (
                <div key={ord.id} className="p-3.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-foreground flex items-center gap-2">
                      <span className="font-mono">{ord.id}</span>
                      <span>•</span>
                      <span>{ord.customer}</span>
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">
                      Emitido em: {ord.date} • {ord.itemsCount} itens
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-bold text-foreground tabular-nums">
                      {new Intl.NumberFormat('pt-BR', {
                        style: 'currency',
                        currency: 'BRL',
                      }).format(ord.total)}
                    </span>
                    <Badge
                      variant="outline"
                      className={`text-[10px] capitalize ${
                        ord.status === 'pago'
                          ? 'border-emerald-500/50 text-emerald-400'
                          : ord.status === 'faturado'
                            ? 'border-blue-500/50 text-blue-400'
                            : 'border-amber-500/50 text-amber-400'
                      }`}
                    >
                      {ord.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Aba Catálogo */}
        <TabsContent value="catalogo" className="space-y-4">
          <Card className="border shadow-sm">
            <CardHeader className="pb-3 border-b border-border/50">
              <CardTitle className="text-sm font-semibold">
                Catálogo de Produtos em Estoque
              </CardTitle>
              <CardDescription className="text-xs">
                Consulta de SKU, preço de custo, margem e posição física por unidade
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-muted/40 text-muted-foreground border-b border-border/60">
                    <tr>
                      <th className="p-3">SKU</th>
                      <th className="p-3">Nome / Descrição</th>
                      <th className="p-3">Categoria</th>
                      <th className="p-3">Marca</th>
                      <th className="p-3">Custo</th>
                      <th className="p-3">Venda</th>
                      <th className="p-3">Estoque</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {products.map((p) => (
                      <tr key={p.id} className="hover:bg-muted/20">
                        <td className="p-3 font-mono text-[11px]">{p.sku}</td>
                        <td className="p-3 font-semibold text-foreground">{p.name}</td>
                        <td className="p-3 text-muted-foreground">{p.category}</td>
                        <td className="p-3 text-muted-foreground">{p.brand}</td>
                        <td className="p-3 text-muted-foreground">
                          {new Intl.NumberFormat('pt-BR', {
                            style: 'currency',
                            currency: 'BRL',
                          }).format(p.costPrice)}
                        </td>
                        <td className="p-3 font-bold text-foreground tabular-nums">
                          {new Intl.NumberFormat('pt-BR', {
                            style: 'currency',
                            currency: 'BRL',
                          }).format(p.price)}
                        </td>
                        <td className="p-3">
                          <Badge
                            variant="outline"
                            className={
                              p.stock <= p.minStock
                                ? 'border-amber-500/50 text-amber-400'
                                : 'border-border'
                            }
                          >
                            {p.stock} {p.unit}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
