import React, { useMemo, useState } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { toast } from 'sonner'
import { UserCog, ShieldCheck, ShieldOff, KeyRound, Building2, Info } from 'lucide-react'
import {
  MANAGEABLE_PROFILE_IDS,
  ACCESS_ACCOUNTS,
  ACCUMULABLE_PROFILES,
  credentialMenuViews,
  credentialProfilesLabel,
} from '@/lib/accessControl'

/**
 * Área do GERENTE: libera e revoga acessos e cria CREDENCIAIS INDIVIDUAIS
 * vinculadas a uma pessoa da equipe, com UM OU MAIS perfis acumulados.
 * Em filiais, quem libera o acesso do gerente é o administrador (owner).
 */
export const GestaoAcessosView: React.FC = () => {
  const {
    currentProfile,
    currentCompany,
    accessGrants,
    grantAccess,
    revokeAccess,
    generateAccess,
    demoProfiles,
    individualCredentials,
    createIndividualCredential,
    setIndividualCredentialActive,
  } = useAppState()

  const isOwner = currentProfile.role === 'owner'
  const isManager = currentProfile.role === 'manager'
  const canManage = isOwner || isManager

  // Formulário de credencial individual (vínculo pessoa → perfis)
  const [personId, setPersonId] = useState<string>('none')
  const [newName, setNewName] = useState('')
  const [selectedProfiles, setSelectedProfiles] = useState<string[]>([])

  const teamMembers = useMemo(
    () => demoProfiles.filter((p) => p.companyId === currentCompany.id),
    [demoProfiles, currentCompany.id],
  )

  const companyCredentials = useMemo(
    () => individualCredentials.filter((c) => c.companyId === currentCompany.id),
    [individualCredentials, currentCompany.id],
  )

  const selectedPerson = teamMembers.find((p) => p.id === personId) ?? null

  const toggleProfile = (profileId: string) => {
    setSelectedProfiles((prev) =>
      prev.includes(profileId) ? prev.filter((id) => id !== profileId) : [...prev, profileId],
    )
  }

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

  const handleCreateCredential = () => {
    const name = selectedPerson ? selectedPerson.name : newName
    if (!name.trim()) {
      toast.error('Vincule a credencial a uma pessoa da equipe ou informe o nome.')
      return
    }
    if (selectedProfiles.length === 0) {
      toast.error('Marque pelo menos um perfil para acumular na credencial.')
      return
    }
    const created = createIndividualCredential({
      personId: selectedPerson ? selectedPerson.id : null,
      personName: name.trim(),
      personRoleLabel: selectedPerson ? selectedPerson.roleLabel : 'Colaborador',
      profileIds: selectedProfiles,
    })
    if (created) {
      toast.success(
        `Credencial criada para ${created.personName}: usuário "${created.username}", senha provisória "${created.password}" — perfis: ${credentialProfilesLabel(created.profileIds)}.`,
        { duration: 10000 },
      )
      setSelectedProfiles([])
      setNewName('')
      setPersonId('none')
    } else {
      toast.error('Não foi possível criar a credencial.')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-lg border bg-card/60 shadow-sm">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground flex items-center gap-2">
            <UserCog className="w-5 h-5 text-muted-foreground" />
            Gestão de Acessos
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {currentCompany.name} • credenciais individuais com perfis acumuláveis.
          </p>
        </div>
        <Badge variant="outline" className="text-[11px] w-fit">
          {isOwner ? 'Administrador da empresa' : 'Gerente'}
        </Badge>
      </div>

      {isOwner && (
        <Card className="border shadow-sm">
          <CardContent className="p-4 flex items-start gap-2.5 text-xs">
            <Building2 className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
            <span className="text-foreground/90">
              Em filiais, o acesso do gerente é liberado pelo administrador da empresa (você).
            </span>
          </CardContent>
        </Card>
      )}

      <Card className="border shadow-sm">
        <CardContent className="p-4 flex items-start gap-2.5 text-xs">
          <Info className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" aria-hidden="true" />
          <span className="text-foreground/90">
            <strong>Regra do bairro:</strong> numa empresa pequena, uma mesma pessoa pode acumular
            TODOS os perfis (recepção + financeiro + gerente etc.) em UM único login — o menu soma
            as áreas de todos os perfis marcados. Em operações maiores, o ideal é um perfil por
            pessoa.
          </span>
        </CardContent>
      </Card>

      <Card className="border shadow-sm">
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
            <KeyRound className="w-4 h-4 text-muted-foreground" /> Nova credencial individual
          </CardTitle>
          <CardDescription className="text-xs">
            Vincule a credencial a uma pessoa da equipe e marque os perfis que ela acumula.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-4 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="cred-person">Pessoa da equipe</Label>
              <Select
                value={personId}
                onValueChange={(v) => {
                  setPersonId(v)
                  if (v !== 'none') setNewName('')
                }}
              >
                <SelectTrigger id="cred-person" aria-label="Selecionar pessoa da equipe">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Outra pessoa (informar nome)</SelectItem>
                  {teamMembers.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.name} — {m.roleLabel}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="cred-name">Nome (quando não estiver na equipe)</Label>
              <Input
                id="cred-name"
                value={selectedPerson ? selectedPerson.name : newName}
                onChange={(e) => setNewName(e.target.value)}
                disabled={!!selectedPerson}
                autoComplete="off"
                placeholder="Ex.: Neusa Camargo"
              />
            </div>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-xs font-medium text-foreground">
              Perfis acumulados (marque um ou mais)
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {ACCUMULABLE_PROFILES.map((p) => (
                <label
                  key={p.id}
                  htmlFor={`cred-profile-${p.id}`}
                  className="flex items-start gap-2.5 p-2.5 rounded-lg border border-border/60 hover:bg-muted/40 cursor-pointer"
                >
                  <Checkbox
                    id={`cred-profile-${p.id}`}
                    checked={selectedProfiles.includes(p.id)}
                    onCheckedChange={() => toggleProfile(p.id)}
                    className="mt-0.5"
                  />
                  <span>
                    <span className="block font-semibold text-foreground">{p.label}</span>
                    <span className="block text-[11px] text-muted-foreground">{p.hint}</span>
                  </span>
                </label>
              ))}
            </div>
            {selectedProfiles.length > 0 && (
              <p className="text-[11px] text-muted-foreground">
                Menu resultante: {credentialMenuViews(selectedProfiles).length} área(s) —{' '}
                {ACCUMULABLE_PROFILES.filter((p) => selectedProfiles.includes(p.id))
                  .map((p) => p.label)
                  .join(' + ')}
              </p>
            )}
          </fieldset>

          <Button type="button" onClick={handleCreateCredential} className="gap-1.5 text-xs">
            <KeyRound className="w-3.5 h-3.5" /> Criar credencial
          </Button>
        </CardContent>
      </Card>

      <Card className="border shadow-sm">
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="text-sm font-semibold">Credenciais individuais</CardTitle>
          <CardDescription className="text-xs">
            Cada credencial pertence a uma pessoa e acumula perfis. Revogar bloqueia o login no
            próximo acesso.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0 divide-y divide-border/40 text-xs">
          {companyCredentials.length === 0 && (
            <p className="p-6 text-center text-muted-foreground">
              Nenhuma credencial individual criada para esta empresa.
            </p>
          )}
          {companyCredentials.map((c) => (
            <div
              key={c.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5"
            >
              <div className="min-w-0">
                <div className="font-medium text-foreground">{c.personName}</div>
                <div className="text-[10px] text-muted-foreground">
                  {c.personRoleLabel} • usuário: {c.username}
                </div>
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {c.profileIds.map((pid) => (
                    <Badge key={pid} variant="outline" className="text-[10px]">
                      {ACCUMULABLE_PROFILES.find((p) => p.id === pid)?.label ?? pid}
                    </Badge>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Badge
                  variant="outline"
                  className={`text-[10px] ${
                    c.active
                      ? 'border-emerald-500/50 text-emerald-400'
                      : 'border-border text-muted-foreground'
                  }`}
                >
                  {c.active ? 'ativo' : 'revogado'}
                </Badge>
                {c.active ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-[10px] gap-1"
                    onClick={() => {
                      if (!window.confirm(`Revogar credencial de ${c.personName}?`)) return
                      setIndividualCredentialActive(c.id, false)
                      toast.success(`Credencial de ${c.personName} revogada.`)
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
                      setIndividualCredentialActive(c.id, true)
                      toast.success(`Credencial de ${c.personName} liberada.`)
                    }}
                  >
                    <ShieldCheck className="w-3 h-3" /> Liberar
                  </Button>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="border shadow-sm">
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="text-sm font-semibold">Perfis de demonstração</CardTitle>
          <CardDescription className="text-xs">
            Perfis fixos de demonstração (mantidos junto às credenciais individuais).
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0 divide-y divide-border/40 text-xs">
          {accounts.map((a) => {
            const active = accessGrants[a.profileId] !== false
            return (
              <div key={a.profileId} className="flex items-center justify-between gap-3 p-3.5">
                <div>
                  <div className="font-medium text-foreground">{a.label ?? a.username}</div>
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
                        if (!window.confirm(`Revogar acesso de ${a.username}?`)) return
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
                        grantAccess(a.profileId)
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
    </div>
  )
}
