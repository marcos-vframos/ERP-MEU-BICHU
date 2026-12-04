import { useMemo, useState } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'
import type { ProfessionalRole } from '@/types/petErp'
import { Briefcase, MapPin, ToggleLeft, ToggleRight, Users, UsersRound } from 'lucide-react'

const ROLE_LABEL: Record<ProfessionalRole, string> = {
  owner: 'Proprietário(a)',
  manager: 'Gerente',
  reception: 'Recepção',
  vet: 'Médico(a) Veterinário(a)',
  bather: 'Banho',
  groomer: 'Tosa',
  trainer: 'Adestrador(a)',
  monitor: 'Monitor(a)',
  walker: 'Passeador(a)',
}

export const EquipeView: React.FC = () => {
  const { demoProfiles, teamStatus, toggleTeamMemberActive, currentCompany, currentUnit } =
    useAppState()
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<'todos' | ProfessionalRole>('todos')
  const [unitFilter, setUnitFilter] = useState<'todas' | 'minha'>('minha')

  const members = useMemo(() => {
    const term = search.trim().toLowerCase()
    return demoProfiles
      .filter((p) => p.companyId === currentCompany.id)
      .filter((p) => (unitFilter === 'minha' ? p.unitId === currentUnit.id : true))
      .filter((p) => (roleFilter === 'todos' ? true : p.role === roleFilter))
      .filter(
        (p) =>
          !term ||
          p.name.toLowerCase().includes(term) ||
          ROLE_LABEL[p.role].toLowerCase().includes(term) ||
          (p.licenseNumber ?? '').toLowerCase().includes(term),
      )
  }, [demoProfiles, currentCompany.id, currentUnit.id, unitFilter, roleFilter, search])

  const activeCount = members.filter((p) => teamStatus[p.id]).length

  const availableRoles = useMemo(
    () =>
      Array.from(
        new Set(demoProfiles.filter((p) => p.companyId === currentCompany.id).map((p) => p.role)),
      ).sort(),
    [demoProfiles, currentCompany.id],
  )

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-lg border bg-card/60 backdrop-blur-sm shadow-sm">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Users className="w-5 h-5 text-primary" />
            Gerenciamento de Equipe
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Cargos, credenciais e situação de hoje — {currentCompany.name}.
          </p>
        </div>
        <Badge
          variant="outline"
          className="text-[11px] gap-1.5 w-fit border-primary/50 text-primary"
        >
          <UsersRound className="w-3.5 h-3.5" />
          {activeCount} de {members.length} ativo(s) no filtro
        </Badge>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <Input
          placeholder="Buscar por nome, cargo ou credencial..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="text-xs h-9 sm:max-w-xs"
          aria-label="Buscar membro da equipe"
        />
        <Select value={roleFilter} onValueChange={(v) => setRoleFilter(v as typeof roleFilter)}>
          <SelectTrigger className="text-xs h-9 sm:w-56" aria-label="Filtrar por cargo">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os cargos</SelectItem>
            {availableRoles.map((r) => (
              <SelectItem key={r} value={r}>
                {ROLE_LABEL[r]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={unitFilter} onValueChange={(v) => setUnitFilter(v as typeof unitFilter)}>
          <SelectTrigger className="text-xs h-9 sm:w-56" aria-label="Filtrar por unidade">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="minha">Minha unidade</SelectItem>
            <SelectItem value="todas">Todas as unidades</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {members.length === 0 && (
          <Card className="md:col-span-2 xl:col-span-3 border shadow-sm">
            <CardContent className="p-8 text-center text-xs text-muted-foreground">
              Nenhum membro encontrado com os filtros atuais.
            </CardContent>
          </Card>
        )}
        {members.map((m) => {
          const active = teamStatus[m.id]
          const unit = currentCompany.units.find((u) => u.id === m.unitId)
          return (
            <Card key={m.id} className="border shadow-sm">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-sm font-semibold">{m.name}</CardTitle>
                    <CardDescription className="text-xs">{ROLE_LABEL[m.role]}</CardDescription>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      'text-[10px] shrink-0',
                      active
                        ? 'border-emerald-500/50 text-emerald-400'
                        : 'border-muted-foreground/40 text-muted-foreground',
                    )}
                  >
                    {active ? 'Em atividade hoje' : 'Folga / inativo'}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs">
                {m.licenseNumber && (
                  <p className="flex items-center gap-1.5 text-muted-foreground">
                    <Briefcase className="w-3.5 h-3.5 shrink-0" />
                    Credencial: {m.licenseNumber}
                  </p>
                )}
                <p className="flex items-center gap-1.5 text-muted-foreground">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  Unidade: {unit?.name ?? m.unitId}
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-2 h-8 text-[11px] gap-1.5"
                  aria-pressed={active}
                  onClick={() => toggleTeamMemberActive(m.id)}
                >
                  {active ? (
                    <>
                      <ToggleRight className="w-4 h-4 text-emerald-400" /> Marcar como folga
                    </>
                  ) : (
                    <>
                      <ToggleLeft className="w-4 h-4" /> Marcar como ativo
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
