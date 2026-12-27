import { createEdgeHandler } from './handler.mjs'
const keys = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') || '{}')
const publishableKey = keys.default || Deno.env.get('SUPABASE_ANON_KEY')
const origins = (Deno.env.get('ERP_AGENDA_ALLOWED_ORIGINS') || '')
  .split(',')
  .map((x) => x.trim())
  .filter(Boolean)
const railwayHomologOrigin = 'https://erp-web-homologacao-homologacao.up.railway.app'
Deno.serve(
  createEdgeHandler({
    supabaseUrl: Deno.env.get('SUPABASE_URL'),
    publishableKey,
    allowedOrigins: ['http://localhost:5173', railwayHomologOrigin, ...origins],
  }),
)
