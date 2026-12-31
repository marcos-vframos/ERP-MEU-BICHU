import { useEffect, useState } from 'react'
import { RefreshCw, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { loadAuthorizedUnits } from '@/services/agenda/homologCatalog'
import { loadStock, stockReadRoles, type StockProduct } from '@/services/stock/stockApi'

type BranchResult = { id: string; name: string; products: StockProduct[] | null }

const qty = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 })

export function BranchStock({ unitId, actorId }: { unitId: string; actorId: string }) {
  const [rows, setRows] = useState<BranchResult[] | null>(null)
  const [search, setSearch] = useState('')
  const [branch, setBranch] = useState('')
  const [error, setError] = useState('')
  const [refresh, reload] = useState(0)
  const [page, setPage] = useState(0)
  useEffect(() => {
    let active = true
    setRows(null)
    setError('')
    async function load() {
      const units = await loadAuthorizedUnits(actorId)
      const selected = units.find((unit) => unit.id === unitId)
      if (!selected) throw Error('A filial selecionada não está disponível.')
      const branches = units.filter(
        (unit) =>
          unit.companyId === selected.companyId &&
          unit.roles.some((role) => stockReadRoles.includes(role)),
      )
      const results: BranchResult[] = []
      for (let index = 0; active && index < branches.length; index += 4) {
        results.push(
          ...(await Promise.all(
            branches.slice(index, index + 4).map(async (unit) => ({
              id: unit.id,
              name: unit.name,
              products: await loadStock(unit.id).then(
                (data) => data.products,
                () => null,
              ),
            })),
          )),
        )
      }
      if (active) setRows(results)
    }
    void load().catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : 'Falha ao consultar o estoque.')
    })
    return () => {
      active = false
    }
  }, [unitId, actorId, refresh])

  const term = search.trim().toLocaleLowerCase('pt-BR')
  const products = (rows ?? [])
    .filter((row) => !branch || row.id === branch)
    .flatMap((row) =>
      (row.products ?? [])
        .filter((product) =>
          [product.name, product.sku].some((s) => s.toLocaleLowerCase('pt-BR').includes(term)),
        )
        .map((product) => ({ product, branch: row })),
    )
  const totalPages = Math.max(1, Math.ceil(products.length / 30))
  const currentPage = Math.min(page, totalPages - 1)
  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">Estoque por filial</h3>
          <p className="text-sm text-muted-foreground">
            Saldos por produto nas filiais autorizadas desta empresa.
          </p>
        </div>
        <Button variant="outline" onClick={() => reload((v) => v + 1)} disabled={!rows && !error}>
          <RefreshCw className="mr-2 size-4" />
          Atualizar
        </Button>
      </header>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {!rows && !error && <p role="status">Consultando saldos nas filiais…</p>}
      {rows && (
        <>
          <div className="flex flex-wrap gap-3">
            <div className="relative min-w-[14rem] flex-1">
              <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" />
              <Input
                className="pl-9"
                value={search}
                aria-label="Buscar produto nas filiais"
                placeholder="Nome ou SKU"
                onChange={(event) => {
                  setSearch(event.target.value)
                  setPage(0)
                }}
              />
            </div>
            <select
              aria-label="Filial"
              className="rounded-md border border-input bg-background px-3 text-sm"
              value={branch}
              onChange={(event) => {
                setBranch(event.target.value)
                setPage(0)
              }}
            >
              <option value="">Todas as filiais autorizadas</option>
              {rows.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </select>
          </div>
          {rows.some((row) => !row.products) && (
            <p role="alert" className="text-sm text-destructive">
              Consulta indisponível em{' '}
              {rows
                .filter((row) => !row.products)
                .map((row) => row.name)
                .join(', ')}
              .
            </p>
          )}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Produto / SKU</TableHead>
                <TableHead>Filial</TableHead>
                <TableHead className="text-right">Saldo físico</TableHead>
                <TableHead className="text-right">Disponível</TableHead>
                <TableHead className="text-right">Mínimo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {products
                .slice(currentPage * 30, (currentPage + 1) * 30)
                .map(({ product, branch: row }) => (
                  <TableRow key={row.id + ':' + product.id}>
                    <TableCell>
                      {product.name}
                      <span className="block text-xs text-muted-foreground">{product.sku}</span>
                    </TableCell>
                    <TableCell>{row.name}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {qty.format(product.quantity)} {product.unit}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {qty.format(Math.max(0, product.quantity - product.expiredQuantity))}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {qty.format(product.minQuantity)}
                    </TableCell>
                  </TableRow>
                ))}
              {products.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5}>
                    Nenhum produto encontrado nas filiais consultadas.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          <footer className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm text-muted-foreground">
              {products.length} registros · Página {currentPage + 1} de {totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage === 0}
                onClick={() => setPage(currentPage - 1)}
              >
                Anterior
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage + 1 >= totalPages}
                onClick={() => setPage(currentPage + 1)}
              >
                Próxima
              </Button>
            </div>
          </footer>
        </>
      )}
    </section>
  )
}
