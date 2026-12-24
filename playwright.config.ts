import { defineConfig, devices } from '@playwright/test'

// Tests run against a production build under a sub-path, like GitHub Pages, with
// generated panoramas and the local Supabase stack ("npx supabase start").
const url = 'http://localhost:4174/postmarked/'
const gl = { launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } }

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  expect: { timeout: 20_000 },
  fullyParallel: true,
  workers: 3,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: { baseURL: url, trace: 'retain-on-failure', actionTimeout: 15_000 },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'], ...gl } }],
  webServer: {
    command: 'npx vite build --outDir dist-e2e --logLevel warn && npx vite preview --outDir dist-e2e --port 4174 --strictPort',
    url,
    reuseExistingServer: false,
    env: {
      VITE_BASE: '/postmarked/',
      VITE_IMAGERY: 'fixture',
      VITE_SUPABASE_URL: 'http://127.0.0.1:55321',
      // The CLI's fixed key for local stacks. It opens nothing outside this computer.
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH',
    },
  },
})
