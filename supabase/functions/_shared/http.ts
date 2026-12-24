import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import type { ErrorCode } from './types.ts'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-supabase-api-version',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

export class Refusal extends Error {
  constructor(public code: ErrorCode, public status = 400) { super(code) }
}

function secretKey(): string {
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS')
  if (keys) {
    const found = (JSON.parse(keys) as Record<string, string>).default
    if (found) return found
  }
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!legacy) throw new Error('No Supabase secret key in the environment')
  return legacy
}

export const admin: SupabaseClient = createClient(Deno.env.get('SUPABASE_URL')!, secretKey(), {
  auth: { persistSession: false, autoRefreshToken: false },
})

/** The signed-in user, or null for a guest. The token is always checked with Supabase Auth. */
export async function caller(req: Request): Promise<{ id: string; email?: string } | null> {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? ''
  if (token.split('.').length !== 3) return null // guests send the publishable key, which is not a JWT
  const { data, error } = await admin.auth.getUser(token)
  if (error) return null
  return data.user
}

export function serve(handler: (body: Record<string, unknown>, req: Request) => Promise<unknown>) {
  const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors })
  Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors })
    if (req.method !== 'POST') return reply({ error: 'bad_request' }, 405)
    try {
      const body = await req.json().catch(() => null)
      if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Refusal('bad_request')
      return reply(await handler(body, req))
    } catch (e) {
      if (e instanceof Refusal) return reply({ error: e.code }, e.status)
      console.error(e)
      return reply({ error: 'server' }, 500)
    }
  })
}
