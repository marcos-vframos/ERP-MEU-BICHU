/**
 * Modo de operação da agenda (CICLO 014) — DEMO × HOMOLOGAÇÃO, explicitamente
 * separados, SEM fallback silencioso entre eles.
 *
 * - DEMO: estado local (`AppStateContext` + `src/data/`) — o modo de sempre,
 *   default e preservado integralmente.
 * - HOMOLOGACAO: adapter HTTP real (`buildHttpAgendaApi`) apontado para a base
 *   de homologação do backend (edge function `erp-agenda`), autenticado com o
 *   JWT REAL da sessão Supabase (`supabase.auth.getSession()`). Toda falha
 *   real (rede, 401, 409) sobe como erro real para a UI — nunca cai para o
 *   modo demo.
 *
 * Base da API (homologação autorizada por Marcos; HOMOLOGACAO_AGENDA.md na
 * branch `dev/chatgpt`):
 *   https://eddsdxfoassauccpzbie.supabase.co/functions/v1/erp-agenda
 * O prefixo `/functions/v1/erp-agenda` é preservado na composição das cinco
 * rotas oficiais `/v1/agenda/...`. A URL pode ser sobrescrita por ambiente via
 * `VITE_AGENDA_API_BASE_URL` (sem fallback para outro destino).
 *
 * A preferência de modo é persistida por usuário no localStorage
 * (`erp-agenda-mode:<userId>`; sem usuário logado, chave `erp-agenda-mode`).
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { buildHttpAgendaApi } from '@/services/agenda/httpAgendaApi'
import type { AgendaApiV1 } from '@/services/agenda/types'
import { supabase } from '@/lib/supabase/client'

export const HOMOLOG_BASE_URL =
  import.meta.env.VITE_AGENDA_API_BASE_URL ||
  'https://eddsdxfoassauccpzbie.supabase.co/functions/v1/erp-agenda'

export type AgendaMode = 'demo' | 'homologacao'

export const AGENDA_MODE_LABELS: Record<AgendaMode, string> = {
  demo: 'DEMO',
  homologacao: 'HOMOLOGAÇÃO',
}

const STORAGE_KEY_PREFIX = 'erp-agenda-mode'

function storageKeyFor(userId: string | null): string {
  return userId ? `${STORAGE_KEY_PREFIX}:${userId}` : STORAGE_KEY_PREFIX
}

function parseMode(raw: unknown): AgendaMode | null {
  return raw === 'demo' || raw === 'homologacao' ? raw : null
}

function readStoredMode(userId: string | null): AgendaMode {
  if (typeof window === 'undefined') return 'demo'
  try {
    return parseMode(window.localStorage.getItem(storageKeyFor(userId))) ?? 'demo'
  } catch {
    return 'demo'
  }
}

/** Token real da sessão Supabase (null = sem sessão — o adapter devolve erro fechado). */
export async function getSupabaseSessionToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession()
  return data.session?.access_token ?? null
}

type AgendaModeContextValue = {
  mode: AgendaMode
  setMode: (mode: AgendaMode) => void
  /**
   * Adapter ativo conforme o modo selecionado: em DEMO o consumidor usa o
   * adapter local (`AppStateContext`); em HOMOLOGAÇÃO este é o adapter HTTP
   * real — construído aqui, com a base de homologação e o JWT da sessão.
   */
  buildAdapter: () => AgendaApiV1
  /** true quando HOMOLOGAÇÃO está selecionado sem sessão Supabase ativa. */
  homologacaoSemSessao: boolean
}

const AgendaModeContext = createContext<AgendaModeContextValue | null>(null)

export function AgendaModeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<AgendaMode>('demo')
  const [userId, setUserId] = useState<string | null>(null)

  // Sessão Supabase: a preferência de modo é POR USUÁRIO; ao deslogar, o modo
  // volta a DEMO e nenhuma chamada de homologação é disparada (o adapter real
  // só é construído quando o modo HOMOLOGAÇÃO está selecionado E há sessão).
  useEffect(() => {
    let active = true
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return
        const uid = data.session?.user?.id ?? null
        setUserId(uid)
        setModeState(uid ? readStoredMode(uid) : 'demo')
      })
      .catch(() => {
        if (active) setUserId(null)
      })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const uid = session?.user?.id ?? null
      setUserId(uid)
      // Logout (sessão some) → modo DEMO explícito, sem chamadas pendentes.
      setModeState(uid ? readStoredMode(uid) : 'demo')
    })
    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [])

  const setMode = useCallback(
    (next: AgendaMode) => {
      setModeState(next)
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(storageKeyFor(userId), next)
        } catch {
          // localStorage indisponível: a preferência vale só para a sessão.
        }
      }
    },
    [userId],
  )

  const buildAdapter = useCallback((): AgendaApiV1 => {
    return buildHttpAgendaApi({
      baseUrl: HOMOLOG_BASE_URL,
      getSessionToken: getSupabaseSessionToken,
    })
  }, [])

  const value = useMemo(
    () => ({
      mode,
      setMode,
      buildAdapter,
      homologacaoSemSessao: mode === 'homologacao' && !userId,
    }),
    [mode, setMode, buildAdapter, userId],
  )

  return <AgendaModeContext.Provider value={value}>{children}</AgendaModeContext.Provider>
}

export function useAgendaMode(): AgendaModeContextValue {
  const ctx = useContext(AgendaModeContext)
  if (!ctx) {
    throw new Error('useAgendaMode deve ser usado dentro de AgendaModeProvider')
  }
  return ctx
}
