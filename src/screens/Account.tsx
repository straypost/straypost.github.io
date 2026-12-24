import { useState, type ComponentProps, type FormEvent, type ReactNode } from 'react'
import type { AuthError } from '@supabase/supabase-js'
import { api } from '../lib/api.ts'
import { APP_NAME, GOOGLE_SIGN_IN, HOME_URL } from '../lib/config.ts'
import { go, returnTo } from '../lib/router.ts'
import { claimName, useSession } from '../lib/session.tsx'
import { sound, useSound } from '../lib/sound.ts'
import { supabase } from '../lib/supabase.ts'
import { FailureNotice, Page, Sorting } from './common.tsx'

const MIN_PASSWORD = 8
const NAME_RULE = '2 to 20 letters or numbers. Spaces, dots, dashes, underscores and apostrophes are fine in the middle.'

function authMessage(error: AuthError): string {
  switch (error.code) {
    case 'invalid_credentials': return 'That email and password do not match.'
    case 'email_not_confirmed': return 'This address is not confirmed yet. Open the link in the email we sent, or send a new one.'
    case 'weak_password': return `Choose a longer or less common password, at least ${MIN_PASSWORD} characters.`
    case 'same_password': return 'That is already your password. Choose a different one.'
    case 'email_exists': return 'That address cannot be used. Try another one.'
    case 'email_address_invalid': case 'validation_failed': return 'That email address does not look right.'
    case 'over_email_send_rate_limit': return 'Too many emails were sent just now. Wait a while, then try again.'
    case 'over_request_rate_limit': return 'Too many attempts. Wait a few minutes, then try again.'
    case 'email_address_not_authorized': return 'The site owner has not finished setting up email, so we cannot send to this address yet.'
  }
  if (error.name === 'AuthRetryableFetchError') {
    // Supabase uses this name for its own 5xx errors too. Only status 0 means that nothing answered.
    return error.status ? 'Something went wrong on our side, not yours. Try again later.' : 'No connection. Check it and try again.'
  }
  return 'That did not work. Try again in a moment.'
}

function Field({ label, hint, ...input }: { label: string; hint?: string } & ComponentProps<'input'>) {
  const id = `f-${input.name}`
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} required aria-describedby={hint && `${id}-hint`} {...input} />
      {hint && <p className="hint" id={`${id}-hint`}>{hint}</p>}
    </div>
  )
}

/** A form that runs one request at a time. The handler returns an error to show, or nothing. */
function Form({ submit, onSubmit, children, danger }: {
  submit: string; onSubmit: (values: Record<string, string>) => Promise<string | void>; children: ReactNode; danger?: boolean
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const handle = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const values = Object.fromEntries([...new FormData(e.currentTarget)].map(([k, v]) => [k, String(v)]))
    setBusy(true)
    setError(null)
    try {
      setError((await onSubmit(values)) ?? null)
    } catch {
      setError('That did not work. Check your connection and try again.')
    }
    setBusy(false)
  }
  return (
    <form className="form" onSubmit={handle}>
      {children}
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className={`btn ${danger ? 'danger' : ''}`} disabled={busy}>{busy ? 'One moment' : submit}</button>
    </form>
  )
}

const Google = () => GOOGLE_SIGN_IN && (
  <button className="btn quiet wide" onClick={() => supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: HOME_URL } })}>Continue with Google</button>
)

function Sent({ to, children, again }: { to: string; children: ReactNode; again: () => Promise<{ error: AuthError | null }> }) {
  const [note, setNote] = useState<string | null>(null)
  return (
    <section className="slip" role="status">
      <h2>Check your inbox</h2>
      <p>{children} <strong>{to}</strong>. It can take a minute, and it may land in spam.</p>
      <button className="btn quiet" onClick={async () => {
        const { error } = await again()
        setNote(error ? authMessage(error) : 'Sent again.')
      }}>Send it again</button>
      {note && <p role="status">{note}</p>}
    </section>
  )
}

export function SignIn() {
  const [unconfirmed, setUnconfirmed] = useState<string | null>(null)
  if (unconfirmed) {
    return (
      <Page title="Confirm your address">
        <Sent to={unconfirmed} again={() => supabase.auth.resend({ type: 'signup', email: unconfirmed, options: { emailRedirectTo: HOME_URL } })}>
          Your account is waiting for you to open the link we sent to
        </Sent>
      </Page>
    )
  }
  return (
    <Page title="Sign in" className="narrow">
      <Form submit="Sign in" onSubmit={async ({ email, password }) => {
        const { error } = await supabase.auth.signInWithPassword({ email: email!, password: password! })
        if (error?.code === 'email_not_confirmed') return setUnconfirmed(email!)
        if (error) return authMessage(error)
        go(returnTo.take(), true)
      }}>
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field label="Password" name="password" type="password" autoComplete="current-password" />
      </Form>
      <Google />
      <p className="form-links"><a href="#/sign-up">Open an account</a><a href="#/forgot">Forgot your password?</a></p>
    </Page>
  )
}

export function SignUp() {
  const [sent, setSent] = useState<string | null>(null)
  if (sent) {
    return (
      <Page title="Nearly there">
        <Sent to={sent} again={() => supabase.auth.resend({ type: 'signup', email: sent, options: { emailRedirectTo: HOME_URL } })}>
          Open the link we sent to
        </Sent>
      </Page>
    )
  }
  return (
    <Page title="Open an account" className="narrow">
      <Form submit="Open account" onSubmit={async ({ email, password, name }) => {
        const { data, error } = await supabase.auth.signUp({
          email: email!, password: password!, options: { emailRedirectTo: HOME_URL, data: { wanted_name: name!.trim() } },
        })
        if (error) return authMessage(error)
        if (data.session) go(returnTo.take(), true)
        else setSent(email!)
      }}>
        <NameField />
        <Field label="Email" name="email" type="email" autoComplete="email" hint="Only for account emails. Other players never see it." />
        <Field label="Password" name="password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD} hint={`At least ${MIN_PASSWORD} characters.`} />
      </Form>
      <Google />
      <p className="form-links"><a href="#/sign-in">I already have an account</a></p>
    </Page>
  )
}
const NameField = ({ value }: { value?: string }) => (
  <Field label="Display name" name="name" autoComplete="nickname" minLength={2} maxLength={20} defaultValue={value} hint={NAME_RULE} />
)

export function Forgot() {
  const [sent, setSent] = useState<string | null>(null)
  const send = (email: string) => supabase.auth.resetPasswordForEmail(email, { redirectTo: HOME_URL })
  if (sent) return <Page title="Reset your password"><Sent to={sent} again={() => send(sent)}>If there is an account for it, a reset link is on its way to</Sent></Page>
  return (
    <Page title="Reset your password" className="narrow">
      <Form submit="Send a reset link" onSubmit={async ({ email }) => {
        const { error } = await send(email!)
        if (error) return authMessage(error)
        setSent(email!)
      }}>
        <Field label="Email" name="email" type="email" autoComplete="email" />
      </Form>
      <p className="form-links"><a href="#/sign-in">Back to sign in</a></p>
    </Page>
  )
}

export function NewPassword() {
  const { user, ready } = useSession()
  if (!ready) return <Page title="Choose a new password"><Sorting text="One moment" /></Page>
  if (!user) return <Page title="Choose a new password"><p>Open the link in your reset email first, or <a href="#/forgot">ask for a new one</a>.</p></Page>
  return (
    <Page title="Choose a new password" className="narrow">
      <Form submit="Save password" onSubmit={async ({ password }) => {
        const { error } = await supabase.auth.updateUser({ password: password! })
        if (error) return authMessage(error)
        go('settings', true)
      }}>
        <Field label="New password" name="password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD} hint={`At least ${MIN_PASSWORD} characters.`} />
      </Form>
    </Page>
  )
}

/** Shown once after the first sign-in when no display name has been claimed. */
export function ClaimName() {
  const { user, reload, failed } = useSession()
  if (failed) return <Page title="Your account"><FailureNotice code="offline" retry={() => void reload()} /></Page>
  const wanted: unknown = user?.user_metadata?.wanted_name
  return (
    <Page title="Pick a display name" className="narrow">
      <p>{typeof wanted === 'string' ? `“${wanted}” is taken or not allowed, so choose another name.` : 'This is the name other players see on the boards.'}</p>
      <Form submit="Use this name" onSubmit={async ({ name }) => {
        const result = await claimName(user!, name!.trim())
        if (result === 'taken') return 'Somebody already has that name.'
        if (result === 'invalid') return NAME_RULE
        if (result === 'error') return 'That did not work. Try again in a moment.'
        await reload()
        go(returnTo.take(), true)
      }}>
        <NameField />
      </Form>
      <button className="btn quiet" onClick={() => supabase.auth.signOut()}>Sign out</button>
    </Page>
  )
}

export function Settings() {
  const { user, name, ready, reload } = useSession()
  const soundOn = useSound()
  const [saved, setSaved] = useState<Record<string, string>>({})
  const note = (key: string, text: string) => setSaved({ [key]: text })
  const Saved = ({ of }: { of: string }) => <p className="saved" role="status">{saved[of]}</p>
  if (!ready) return <Page title="Settings"><Sorting text="Fetching your details" /></Page>

  const soundRow = (
    <section>
      <h2>Sound</h2>
      <label className="check"><input type="checkbox" checked={soundOn} onChange={sound.toggle} />Play a thump when a stamp lands</label>
    </section>
  )
  if (!user) {
    return (
      <Page title="Settings" className="settings">
        {soundRow}
        <section>
          <h2>Account</h2>
          <p>An account lets you play Daily Post, keep a streak and send chain letters.</p>
          <div className="actions"><a className="btn" href="#/sign-in">Sign in</a><a className="btn quiet" href="#/sign-up">Open an account</a></div>
        </section>
      </Page>
    )
  }
  const hasPassword = user.identities?.some((i) => i.provider === 'email') ?? true
  return (
    <Page title="Settings" className="settings">
      <section>
        <h2>Display name</h2>
        <Form key={name} submit="Save name" onSubmit={async ({ name: next }) => {
          const { error } = await supabase.from('profiles').update({ display_name: next!.trim() }).eq('id', user.id)
          if (error) return error.code === '23505' ? 'Somebody already has that name.' : error.code === '23514' ? NAME_RULE : 'That did not work. Try again.'
          await reload()
          note('name', 'Name saved.')
        }}>
          <NameField value={name ?? ''} />
        </Form>
        <Saved of="name" />
      </section>
      <section>
        <h2>Email</h2>
        <p>You sign in with <strong>{user.email}</strong>.</p>
        <Form submit="Change email" onSubmit={async ({ email }) => {
          const { error } = await supabase.auth.updateUser({ email: email! }, { emailRedirectTo: HOME_URL })
          if (error) return authMessage(error)
          note('email', 'We sent a link to both your old and new address. Open both to finish the change.')
        }}>
          <Field label="New email" name="email" type="email" autoComplete="email" />
        </Form>
        <Saved of="email" />
      </section>
      <section>
        <h2>Password</h2>
        <Form submit={hasPassword ? 'Change password' : 'Set a password'} onSubmit={async ({ current, password }) => {
          if (hasPassword) {
            const { error } = await supabase.auth.signInWithPassword({ email: user.email!, password: current! })
            if (error) return error.code === 'invalid_credentials' ? 'Your current password is not right.' : authMessage(error)
          }
          const { error } = await supabase.auth.updateUser({ password: password!, ...(hasPassword && { current_password: current }) })
          if (error) return authMessage(error)
          await supabase.auth.signOut({ scope: 'others' })
          note('password', 'Password changed. Other devices were signed out.')
        }}>
          {hasPassword && <Field label="Current password" name="current" type="password" autoComplete="current-password" />}
          <Field label="New password" name="password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD} hint={`At least ${MIN_PASSWORD} characters.`} />
        </Form>
        <Saved of="password" />
      </section>
      {soundRow}
      <section>
        <h2>Sign out</h2>
        <button className="btn quiet" onClick={async () => { await supabase.auth.signOut({ scope: 'local' }); go('') }}>Sign out of this device</button>
      </section>
      <section className="danger-zone">
        <h2>Delete account</h2>
        <p>This removes your account, email, scores and streak for good. Chain letters you sent keep working without your name.</p>
        <Form submit="Delete my account" danger onSubmit={async ({ confirm }) => {
          if (confirm !== name) return 'Type your display name exactly as shown to confirm.'
          await api.deleteAccount(confirm!)
          await supabase.auth.signOut({ scope: 'local' })
          go('', true)
        }}>
          <Field label={`Type “${name}” to confirm`} name="confirm" autoComplete="off" />
        </Form>
      </section>
    </Page>
  )
}

export function About() {
  return (
    <Page title="Credits and privacy" className="prose">
      <h2>Photos</h2>
      <p>Street photos come from contributors to <a href="https://www.mapillary.com/" target="_blank" rel="noreferrer">Mapillary</a>, shared under <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>. The photographer is credited during play. The link to the exact photo appears after your guess, because it shows the location.</p>
      <h2>Map</h2>
      <p>Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors. Tiles by <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">OpenFreeMap</a>, schema by <a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">OpenMapTiles</a>. Country borders come from Natural Earth and may differ from local views.</p>
      <h2>Type</h2>
      <p>Anybody by Tyler Finck, and Averia Serif Libre by Dan Sayers, both under the SIL Open Font License.</p>
      <h2>Privacy</h2>
      <p>{APP_NAME} stores your email address, display name, guesses and scores. Other players only see your display name and scores. We send account emails and nothing else. You can delete everything from Settings. Photos and map tiles load straight from Mapillary and OpenFreeMap, which see your IP address like any website you visit.</p>
      <p>Guest games are deleted after about a week.</p>
    </Page>
  )
}
