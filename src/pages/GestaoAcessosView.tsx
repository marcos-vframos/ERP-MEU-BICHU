import React, { useState } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
import { toast } from 'sonner'
import { UserCog, ShieldCheck, ShieldOff, KeyRound, Building2 } from 'lucide-react'
import { MANAGEABLE_PROFILE_IDS, ACCESS_ACCOUNTS } from '@/lib/accessControl'

/**
 * Área do GERENTE (Fase 1): libera e revoga acessos, gera novos acessos.
 * Em filiais, quem libera o acesso do gerente é o administrador (owner) —
 * o owner também enxerga esta tela.
 */
export const GestaoAcessosView: React.FC = () => {
  const { currentProfile, currentCompany, accessGrants, grantAccess, revokeAccess } = useAppState()

  const isOwner = currentProfile.role === 'owner'
  const isManager = currentProfile.role === 'manager'
  const canManage = isOwner || isManager

  const [newRole, setNewRole] = useState('reception')
  const [newName, setNewName] = useState('')

  if (!canManage) {
    return (
      <Card className="border shadow-sm">
        <CardHeader>
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <ShieldOff className="w-4 h-4 text-red-400" /> Acesso restrito
          </CardTitle>
          <CardDescription className="text-xs">
            Somente o Gerente da empresa (ou o Administrador, no caso de filiais) acessa esta área.
          </CardDescription>
        </CardHeader>
      </Card>
    )
  }

  const accounts = ACCESS_ACCOUNTS.filter((a) => MANAGEABLE_PROFILE_IDS.includes(a.profileId))

  const handleGenerate = () => {
    if (!newName.trim()) {
      toast.error('Informe o nome do colaborador para o novo acesso.')
      return
    }
    const created = grantAccess(newRole, newName.trim())
    if (created) {
      toast.success(
        `Novo acesso gerado: usuário "${created.username}" (senha provisória "${created.password}").`,
      )
      setNewName('')
    } else {
      toast.error('Não foi possível gerar o acesso.')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-lg border bg-card/60 shadow-sm">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <UserCog className="w-5 h-5 text-primary" />
            Gestão de Acessos
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {currentCompany.name} • liberar, revogar e gerar acessos da equipe.
          </p>
        </div>
        <Badge variant="outline" className="text-[11px] w-fit border-primary/50 text-primary">
          {isOwner ? 'Administrador da empresa' : 'Gerente'}
        </Badge>
      </div>

      {isOwner && (
        <Card className="border border-amber-500/40 bg-amber-500/5 shadow-sm">
          <CardContent className="p-4 flex items-start gap-2.5 text-xs">
            <Building2 className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span className="text-foreground/90">
              Em filiais, o acesso do gerente é liberado pelo administrador da empresa (você).
              Confirme abaixo quem recebe a permissão de gerente.
            </span>
          </CardContent>
        </Card>
      )}

      <Card className="border shadow-sm">
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="text-sm font-semibold">Acessos do estabelecimento</CardTitle>
          <CardDescription className="text-xs">
            Revogue ou libere o acesso de cada perfil gerenciável.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0 divide-y divide-border/40 text-xs">
          {accounts.map((a) => {
            const active = accessGrants[a.profileId] !== false
            return (
              <div key={a.profileId} className="flex items-center justify-between gap-3 p-3.5">
                <div>
                  <div className="font-medium text-foreground">
                    {a.label ?? a.username}
                  </div>
                  <div className="text-[10px] text-muted-foreground">usuário: {a.username}</div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    variant="outline"
                    className={`text-[10px] ${
                      active
                        ? 'border-emerald-500/50 text-emerald-400'
                        : 'border-border text-muted-foreground'
                    }`}
                  >
                    {active ? 'ativo' : 'revogado'}
                  </Badge>
                  {active ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-[10px] gap-1"
                      onClick={() => {
                        revokeAccess(a.profileId)
                        toast.success(`Acesso de ${a.username} revogado.`)
                      }}
                    >
                      <ShieldOff className="w-3 h-3" /> Revogar
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-[10px] gap-1"
                      onClick={() => {
                        grantAccess(a.profileId === 'fin_marcos' ? 'financeiro' : a.profileId)
                        toast.success(`Acesso de ${a.username} liberado.`)
                      }}
                    >
                      <ShieldCheck className="w-3 h-3" /> Liberar
                    </Button>
                  )}
                </div>
              </div>
            )
          })}
        </CardContent>
      </Card>

      <Card className="border shadow-sm">
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
            <KeyRound className="w-4 h-4 text-primary" /> Gerar novo acesso
          </CardTitle>
          <CardDescription className="text-xs">
            Cria um usuário com senha provisória para o colaborador informado.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-4 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="new-name">Nome do colaborador</Label>
              <Input
                id="new-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                autoComplete="off"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="new-role">Perfil</Label>
              <Select value={newRole} onValueChange={setNewRole}>
                <SelectTrigger id="new-role" aria-label="Selecionar perfil">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="reception">Balcão</SelectItem>
                  <SelectItem value="vet">Profissional de saúde</SelectItem>
                  <SelectItem value="manager">Gerente</SelectItem>
                  <SelectItem value="financeiro">Financeiro</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <Button type="button" onClick={handleGenerate} className="gap-1.5 text-xs">
            <KeyRound className="w-3.5 h-3.5" /> Gerar acesso
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
