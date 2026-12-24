import { createClient, type EmailOtpType } from '@supabase/supabase-js'
import { SUPABASE_KEY, SUPABASE_URL } from './config.ts'

export const supabase = createClient(SUPABASE_URL || 'http://localhost', SUPABASE_KEY || 'missing', {
  // The links are handled below, so that their errors can be shown properly.
  auth: { flowType: 'pkce', detectSessionInUrl: false },
})

export interface LinkResult { ok: boolean; message: string; route: string }

/**
 * Finishes an email link or a Google redirect. Two shapes arrive here:
 *  ?token_hash=&type=  from our own email templates, works on any device
 *  ?code=              from Google and Supabase's default emails, same browser only
 */
export async function finishAuthLink(): Promise<LinkResult | null> {
  const query = new URLSearchParams(location.search)
  const hash = new URLSearchParams(location.hash.replace(/^#\/?/, ''))
  const get = (key: string) => query.get(key) ?? hash.get(key)
  const code = query.get('code')
  const token = query.get('token_hash')
  const failed = get('error_code') ?? get('error')
  const message = get('message')
  if (!code && !token && !failed && !message) return null
  // Drop the one-time values from the address bar and history before anything else.
  history.replaceState(null, '', location.pathname)

  const expired = { ok: false, route: 'sign-in', message: 'That link has expired or was already used. Sign in, or ask for a new one.' }
  if (failed) {
    return failed === 'access_denied' ? { ok: false, route: 'sign-in', message: 'Sign-in was cancelled.' } : expired
  }
  if (token) {
    const type = (query.get('type') ?? 'email') as EmailOtpType
    const { data, error } = await supabase.auth.verifyOtp({ token_hash: token, type })
    if (error) return expired
    if (type === 'recovery') return { ok: true, route: 'new-password', message: '' }
    if (type === 'email_change') {
      return data.session
        ? { ok: true, route: 'settings', message: 'Your email address has been changed.' }
        : { ok: true, route: 'settings', message: 'One down. Now open the link we sent to your other address.' }
    }
    return { ok: true, route: '', message: 'Address confirmed. Welcome in.' }
  }
  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)
    if (error) {
      return { ok: false, route: 'sign-in', message: 'We could not sign you in from that link. If you were confirming your address, just sign in below.' }
    }
    if ((data as { redirectType?: string | null }).redirectType === 'recovery') return { ok: true, route: 'new-password', message: '' }
    return { ok: true, route: '', message: 'You are signed in.' }
  }
  return { ok: true, route: 'settings', message: 'One down. Now open the link we sent to your other address.' }
}
