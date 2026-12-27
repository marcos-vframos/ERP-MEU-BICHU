import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

// The server remains authoritative for AAL2 and every authorization decision.
export function AccountMfa({ onVerified }: { onVerified: () => void }) {
  const [level, setLevel] = useState<'aal1' | 'aal2' | null>(null)
  const [factors, setFactors] = useState<{ id: string; label: string }[]>([])
  const [pending, setPending] = useState<string[]>([])
  const [factorId, setFactorId] = useState('')
  const [secret, setSecret] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    void Promise.all([
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      supabase.auth.mfa.listFactors(),
    ])
      .then(([aal, list]) => {
        if (!active) return
        if (aal.error || list.error)
          throw Error('Não foi possível consultar a autenticação em duas etapas.')
        setLevel(
          aal.data.currentLevel === 'aal2'
            ? 'aal2'
            : aal.data.currentLevel === 'aal1'
              ? 'aal1'
              : null,
        )
        const totp = list.data.totp.map((f) => ({
          id: f.id,
          label: f.friendly_name || 'Autenticador',
        }))
        setFactors(totp)
        setPending(
          list.data.all
            .filter((f) => f.factor_type === 'totp' && f.status === 'unverified')
            .map((f) => f.id),
        )
        setFactorId(totp[0]?.id ?? '')
      })
      .catch(() => {
        if (active)
          setError(
            'Não foi possível consultar a autenticação em duas etapas. Feche e tente novamente.',
          )
      })
      .finally(() => {
        if (active) setBusy(false)
      })
    return () => {
      active = false
    }
  }, [])
  async function enroll() {
    setBusy(true)
    setError('')
    try {
      const { data, error: e } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'Meu Bichu Work',
      })
      if (e) throw e
      setFactorId(data.id)
      setSecret(data.totp.secret)
      setPending((ids) => [...ids, data.id])
    } catch {
      setError('Não foi possível configurar o autenticador. Tente novamente ou procure suporte.')
    } finally {
      setBusy(false)
    }
  }
  async function cancelEnrollment() {
    setBusy(true)
    setError('')
    try {
      for (const id of pending) {
        // Never remove a verified factor; recheck server state before cancelling.
        const result = await supabase.auth.mfa.listFactors()
        if (result.error) throw result.error
        if (!result.data.all.some((f) => f.id === id && f.status === 'unverified')) continue
        const removed = await supabase.auth.mfa.unenroll({ factorId: id })
        if (removed.error) throw removed.error
      }
      setPending([])
      setSecret('')
      setCode('')
      setFactorId(factors[0]?.id ?? '')
    } catch {
      setError('Não foi possível cancelar a configuração pendente. Tente novamente.')
    } finally {
      setBusy(false)
    }
  }
  async function verify(e: React.FormEvent) {
    e.preventDefault()
    if (!factorId || !/^\d{6}$/.test(code)) return
    setBusy(true)
    setError('')
    try {
      const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId, code })
      if (verifyError) throw verifyError
      const { data, error: aalError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
      if (aalError || data.currentLevel !== 'aal2') throw Error('AAL2 ausente')
      setSecret('')
      setCode('')
      setLevel('aal2')
      setPending([])
      onVerified()
    } catch {
      setCode('')
      setError('Código não confirmado. Confira o autenticador e tente novamente.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card className="max-w-lg">
      <CardHeader>
        <CardTitle>Autenticação em duas etapas</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Obrigatória para acessos administrativos e financeiros. Use seu aplicativo autenticador.
        </p>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {level === 'aal2' ? (
          <p role="status">Sessão verificada em duas etapas.</p>
        ) : level === 'aal1' ? (
          factorId ? (
            <form onSubmit={verify} className="space-y-3">
              {secret ? (
                <div className="space-y-2">
                  <Label>Chave de configuração manual (TOTP)</Label>
                  <p className="break-all select-all font-mono border rounded p-2">{secret}</p>
                  <p className="text-sm">
                    Adicione a chave no autenticador. Não compartilhe nem envie esta chave por
                    mensagem.
                  </p>
                </div>
              ) : (
                <>
                  <Label htmlFor="mfa-factor">Autenticador</Label>
                  <select
                    id="mfa-factor"
                    className="w-full border rounded bg-background p-2"
                    value={factorId}
                    onChange={(e) => setFactorId(e.target.value)}
                  >
                    {factors.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </>
              )}
              <Label htmlFor="mfa-code">Código de seis dígitos</Label>
              <Input
                id="mfa-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
                pattern="[0-9]{6}"
              />
              <Button type="submit" disabled={busy || !/^\d{6}$/.test(code)}>
                Confirmar código
              </Button>
            </form>
          ) : (
            <Button disabled={busy || pending.length > 0} onClick={() => void enroll()}>
              Configurar autenticador
            </Button>
          )
        ) : busy ? (
          <p role="status">Consultando autenticação...</p>
        ) : null}
        {level === 'aal1' && pending.length > 0 && (
          <Button variant="outline" disabled={busy} onClick={() => void cancelEnrollment()}>
            Cancelar configuração pendente
          </Button>
        )}
      </CardContent>
    </Card>
  )
}
