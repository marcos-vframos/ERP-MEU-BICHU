import React, { useState } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { LogIn, KeyRound, Lock, Check } from 'lucide-react'
import { toast } from 'sonner'
import { FINANCE_ACCOUNT, findAccessAccount } from '@/lib/accessControl'
import type { DemoProfile } from '@/types/petErp'

interface LoginModalProps {
  isOpen: boolean
  onClose: () => void
  onLoginSuccess: (profileId: string) => void
}

export const LoginModal: React.FC<LoginModalProps> = ({ isOpen, onClose, onLoginSuccess }) => {
  const { allProfiles, setProfile, currentProfile, loginUnified, loginAsIndividual } = useAppState()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)

  if (!isOpen) return null

  const handleSelectDemoProfile = (prof: DemoProfile) => {
    onLoginSuccess(prof.id)
    setProfile(prof.id)
    onClose()
  }

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const result = loginUnified(username, password)
    if (!result) {
      toast.error(
        'Credenciais inválidas. Confira usuário e senha, ou use um perfil de demonstração.',
      )
      return
    }
    if (result.type === 'individual') {
      // Credencial individual: o usuário entra como a PESSOA, com o menu
      // somando as áreas de todos os perfis acumulados da credencial
      onLoginSuccess(`sessao_${result.credential.id}`)
      loginAsIndividual(result.credential)
      onClose()
      return
    }
    const account = result.account
    // O acesso do Financeiro usa conta DEDICADA (não lista no seletor rápido)
    if (
      account.profileId === FINANCE_ACCOUNT.profileId &&
      !allProfiles.some((p) => p.id === account.profileId)
    ) {
      // Cria sessão dedicada sem mudar o perfil demo atual
      onLoginSuccess(account.profileId)
      toast.success(`Acesso do Financeiro liberado (${account.username}).`)
      onClose()
      return
    }
    onLoginSuccess(account.profileId)
    setProfile(account.profileId)
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Acesso ao sistema"
    >
      <Card className="w-full max-w-lg bg-card text-foreground border-border shadow-xl">
        <CardHeader className="border-b border-border/50 pb-4">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg font-semibold flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-muted-foreground" />
              Acesso ao Sistema
            </CardTitle>
            <Button
              variant="ghost"
              size="sm"
              onClick={onClose}
              className="text-xs text-muted-foreground h-8"
            >
              Fechar
            </Button>
          </div>
          <CardDescription className="text-xs">
            Entre com usuário e senha, ou use um dos perfis de demonstração rápida.
          </CardDescription>
        </CardHeader>

        <CardContent className="pt-4 space-y-4 text-xs">
          <form
            onSubmit={handleFormSubmit}
            className="space-y-3 p-3.5 rounded-lg border border-border/70 bg-muted/20"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="login-username">Usuário ou e-mail</Label>
                <Input
                  id="login-username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="seu.usuario ou e-mail"
                  autoComplete="username"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="login-password">Senha</Label>
                <div className="relative">
                  <Input
                    id="login-password"
                    type={showPass ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    required
                    className="pr-9"
                  />
                  <button
                    type="button"
                    aria-label={showPass ? 'Ocultar senha' : 'Mostrar senha'}
                    onClick={() => setShowPass((s) => !s)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <Lock className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            <Button
              type="submit"
              className="w-full bg-primary hover:bg-primary/90 text-xs gap-1.5 mt-2"
            >
              <LogIn className="w-3.5 h-3.5" /> Entrar com Credencial
            </Button>
          </form>

          <div className="space-y-2">
            <span className="text-xs font-semibold text-muted-foreground block">
              Ou selecione um Perfil de Acesso Direto:
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {allProfiles.map((prof) => {
                const isActive = prof.id === currentProfile.id

                return (
                  <button
                    type="button"
                    key={prof.id}
                    onClick={() => handleSelectDemoProfile(prof)}
                    className={`p-2.5 rounded-lg border text-left transition-all flex items-center justify-between gap-2 ${
                      isActive
                        ? 'border-primary bg-primary/15 font-semibold'
                        : 'border-border/60 hover:bg-muted/40'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <img
                        src={prof.avatar}
                        alt={prof.name}
                        className="w-8 h-8 rounded-full border border-border shrink-0 object-cover"
                        width={32}
                        height={32}
                      />
                      <div>
                        <p className="font-semibold text-foreground text-xs leading-tight">
                          {prof.name}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {prof.roleLabel}
                          {prof.licenseNumber ? ` • ${prof.licenseNumber}` : ''}
                        </p>
                      </div>
                    </div>

                    {isActive && <Check className="w-4 h-4 text-primary shrink-0" />}
                  </button>
                )
              })}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
