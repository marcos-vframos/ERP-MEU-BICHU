import { useMemo, useState } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { EmptyState } from '@/components/EmptyState'
import type { StockItemKind } from '@/types/petErp'
import { toast } from 'sonner'
import { AlertTriangle, PackageSearch, PackageX, Warehouse } from 'lucide-react'

/** Status de saldo do item em relação ao mínimo */
const stockStatus = (item: { quantity: number; minQuantity: number }) => {
  if (item.quantity <= 0) return 'esgotado' as const
  if (item.quantity <= item.minQuantity) return 'baixo' as const
  return 'ok' as const
}

const STATUS_META = {
  ok: { label: 'OK', badge: 'border-emerald-500/50 text-emerald-400' },
  baixo: { label: 'Estoque baixo', badge: 'border-amber-500/50 text-amber-400' },
  esgotado: { label: 'Esgotado', badge: 'border-red-500/60 text-red-400' },
}

const KIND_LABEL: Record<StockItemKind, string> = {
  medicamento: 'Medicamento',
  vacina: 'Vacina',
  insumo: 'Insumo',
  racao: 'Ração',
}

export const EstoqueView: React.FC = () => {
  const { stockItems, adjustStock, currentCompany } = useAppState()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'todos' | 'ok' | 'baixo' | 'esgotado'>('todos')
  const [drafts, setDrafts] = useState<Record<string, string>>({})

  const companyItems = useMemo(
    () => stockItems.filter((i) => i.companyId === currentCompany.id),
    [stockItems, currentCompany.id],
  )

  const items = useMemo(() => {
    const term = search.trim().toLowerCase()
    return companyItems.filter((i) => {
      const matchesTerm =
        !term ||
        i.name.toLowerCase().includes(term) ||
        i.sku.toLowerCase().includes(term) ||
        KIND_LABEL[i.kind].toLowerCase().includes(term)
      const matchesStatus = statusFilter === 'todos' || stockStatus(i) === statusFilter
      return matchesTerm && matchesStatus
    })
  }, [companyItems, search, statusFilter])

  const counts = useMemo(() => {
    const acc = { ok: 0, baixo: 0, esgotado: 0 }
    for (const i of companyItems) acc[stockStatus(i)]++
    return acc
  }, [companyItems])

  const applyDelta = (itemId: string) => {
    const raw = drafts[itemId]?.trim()
    if (!raw) {
      toast.error('Informe a quantidade do ajuste.')
      return
    }
    const delta = Number(raw)
    if (!Number.isInteger(delta) || delta === 0) {
      toast.error('Informe um número inteiro diferente de zero (ex.: 10 ou -2).')
      return
    }
    if (adjustStock(itemId, delta)) {
      setDrafts((prev) => ({ ...prev, [itemId]: '' }))
    }
  }

  const lastUpdateLabel = new Date().toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  })

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-lg border bg-card/60 backdrop-blur-sm shadow-sm">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground flex items-center gap-2">
            <Warehouse className="w-5 h-5 text-muted-foreground" />
            Controle de Estoque
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Medicamentos, vacinas, insumos e rações — saldos, mínimos e ajuste manual —{' '}
            {currentCompany.name}.
          </p>
          <p className="text-[10px] text-muted-foreground tabular-nums mt-1">
            Última atualização {lastUpdateLabel}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {(
          [
            {
              key: 'ok',
              label: 'Itens OK',
              icon: PackageSearch,
              tone: 'text-emerald-600 dark:text-emerald-400',
            },
            {
              key: 'baixo',
              label: 'Estoque baixo',
              icon: AlertTriangle,
              tone: 'text-amber-600 dark:text-amber-400',
            },
            {
              key: 'esgotado',
              label: 'Esgotados',
              icon: PackageX,
              tone: 'text-red-600 dark:text-red-400',
            },
          ] as const
        ).map((c) => (
          <Card key={c.key} className="border shadow-sm">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] text-muted-foreground">{c.label}</p>
                <p className={cn('text-2xl font-bold', c.tone)}>{counts[c.key]}</p>
              </div>
              <c.icon className={cn('w-6 h-6', c.tone)} aria-hidden="true" />
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <Input
          placeholder="Buscar por nome, SKU ou categoria..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="text-xs h-9 sm:max-w-xs"
          aria-label="Buscar item de estoque"
        />
        <Select
          value={statusFilter}
          onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}
        >
          <SelectTrigger className="text-xs h-9 sm:w-48" aria-label="Filtrar por status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os status</SelectItem>
            <SelectItem value="ok">OK</SelectItem>
            <SelectItem value="baixo">Estoque baixo</SelectItem>
            <SelectItem value="esgotado">Esgotados</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card className="border shadow-sm">
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="text-sm font-semibold">Itens ({items.length})</CardTitle>
          <CardDescription className="text-xs">
            Ajuste manual altera o saldo apenas nesta sessão (dados de demonstração em memória).
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {items.length === 0 ? (
            <EmptyState
              icon={PackageSearch}
              title="Nenhum item com esse filtro"
              description={`Limpe a busca ou troque o status para ver todo o estoque de ${currentCompany.name}.`}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[10px] uppercase tracking-wide text-muted-foreground border-b border-border/50">
                    <th className="py-2.5 px-4 font-medium">Item</th>
                    <th className="py-2.5 px-4 font-medium">Categoria</th>
                    <th className="py-2.5 px-4 font-medium">Lote / Validade</th>
                    <th className="py-2.5 px-4 font-medium">Saldo</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                    <th className="py-2.5 px-4 font-medium">Ajuste manual</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((i) => {
                    const st = stockStatus(i)
                    return (
                      <tr key={i.id} className="border-b border-border/40">
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-foreground">{i.name}</div>
                          <div className="text-[10px] text-muted-foreground">SKU {i.sku}</div>
                        </td>
                        <td className="py-2.5 px-4">{KIND_LABEL[i.kind]}</td>
                        <td className="py-2.5 px-4 text-muted-foreground">
                          {i.batch} • {i.expiryDate}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span className="font-semibold text-foreground">{i.quantity}</span>{' '}
                          <span className="text-[10px] text-muted-foreground">
                            {i.unit} (mín. {i.minQuantity})
                          </span>
                        </td>
                        <td className="py-2.5 px-4">
                          <Badge
                            variant="outline"
                            className={cn('text-[10px]', STATUS_META[st].badge)}
                          >
                            {STATUS_META[st].label}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2">
                            <Label htmlFor={`ajuste-${i.id}`} className="sr-only">
                              Quantidade do ajuste para {i.name}
                            </Label>
                            <Input
                              id={`ajuste-${i.id}`}
                              aria-label={`Quantidade do ajuste para ${i.name}`}
                              inputMode="numeric"
                              value={drafts[i.id] ?? ''}
                              onChange={(e) =>
                                setDrafts((prev) => ({ ...prev, [i.id]: e.target.value }))
                              }
                              placeholder="Ex.: 10 ou -2"
                              className="h-8 w-24 text-xs"
                            />
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 text-[11px]"
                              onClick={() => applyDelta(i.id)}
                            >
                              Aplicar
                            </Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
