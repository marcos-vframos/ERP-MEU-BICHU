import React, { useState } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { LogIn, KeyRound, ShieldCheck, Building2, Check, UserCheck, Lock } from 'lucide-react'
import { toast } from 'sonner'

interface LoginModalProps {
  isOpen: boolean
  onClose: () => void
}

export const LoginModal: React.FC<LoginModalProps> = ({ isOpen, onClose }) => {
  const { demoProfiles, setProfile, currentProfile } = useAppState()

  const [username, setUsername] = useState('proprietario')
  const [password, setPassword] = useState('demo123')

  if (!isOpen) return null

  const handleSelectDemoProfile = (profId: string) => {
    const prof = demoProfiles.find((p) => p.id === profId)
    if (prof) {
      setUsername(prof.username)
      setPassword('demo123')
      setProfile(prof.id)
      onClose()
    }
  }

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const matched = demoProfiles.find(
      (p) => p.username.toLowerCase() === username.trim().toLowerCase(),
    )

    if (matched) {
      setProfile(matched.id)
      onClose()
    } else {
      toast.error('Credenciais inválidas. Escolha um dos perfis de demonstração rápidos.')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
      <Card className="w-full max-w-lg bg-card text-foreground border-border shadow-xl">
        <CardHeader className="border-b border-border/50 pb-4">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg font-bold flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-primary" />
              Acesso Profissional — Perfis de Demonstração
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
            Acesse como Proprietário, Gerente, Recepção, Veterinário Clínico ou Especialista em
            Banho/Tosa.
          </CardDescription>
        </CardHeader>

        <CardContent className="pt-4 space-y-4 text-xs">
          {/* Formulário de Login Tradicional */}
          <form
            onSubmit={handleFormSubmit}
            className="space-y-3 p-3.5 rounded-lg border border-border/70 bg-muted/20"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="login-username">Usuário</Label>
                <Input
                  id="login-username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="proprietario, veterinario, etc."
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="login-password">Senha</Label>
                <Input
                  id="login-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
            </div>

            <Button
              type="submit"
              className="w-full bg-primary hover:bg-primary/90 text-xs gap-1.5 mt-2"
            >
              <LogIn className="w-3.5 h-3.5" /> Entrar com Credencial
            </Button>
          </form>

          {/* Perfis Rápidos com 1 Clique (Critério de Aceite 1) */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-muted-foreground block">
              Ou selecione um Perfil de Acesso Direto:
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {demoProfiles.map((prof) => {
                const isActive = prof.id === currentProfile.id

                return (
                  <button
                    type="button"
                    key={prof.id}
                    onClick={() => handleSelectDemoProfile(prof.id)}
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
                        <p className="font-bold text-foreground text-xs leading-tight">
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
