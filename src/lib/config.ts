import app from '../../config/app.json'

const env = import.meta.env
export const APP_NAME = app.name
export const TAGLINE = app.tagline
export const SUPABASE_URL: string = env.VITE_SUPABASE_URL ?? ''
export const SUPABASE_KEY: string = env.VITE_SUPABASE_PUBLISHABLE_KEY ?? ''
export const MAPILLARY_TOKEN: string = env.VITE_MAPILLARY_TOKEN ?? ''
export const FIXTURE_IMAGERY = env.VITE_IMAGERY === 'fixture'
export const GOOGLE_SIGN_IN = env.VITE_GOOGLE_SIGN_IN === 'true'
/** The app's own address, e.g. https://someone.github.io/postmarked/ */
export const HOME_URL = new URL(env.BASE_URL, location.origin).href
export const missingConfig = [
  !SUPABASE_URL && 'VITE_SUPABASE_URL',
  !SUPABASE_KEY && 'VITE_SUPABASE_PUBLISHABLE_KEY',
  !FIXTURE_IMAGERY && !MAPILLARY_TOKEN && 'VITE_MAPILLARY_TOKEN',
].filter((x): x is string => !!x)
