import { supabase } from '@/lib/supabase/client'
import { buildHttpAgendaApi } from './httpAgendaApi'

/** Homologation has an explicitly pinned trusted destination; no JWT to an arbitrary env URL. */
export const HOMOLOG_BASE_URL = 'https://eddsdxfoassauccpzbie.supabase.co/functions/v1/erp-agenda'
export function buildHomologAgendaApi(userId: string) {
  return buildHttpAgendaApi({
    baseUrl: HOMOLOG_BASE_URL,
    getSessionToken: async () => {
      const { data } = await supabase.auth.getSession()
      return data.session?.user.id === userId ? data.session.access_token : null
    },
  })
}
