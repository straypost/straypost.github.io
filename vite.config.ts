import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import app from './config/app.json' with { type: 'json' }

export default defineConfig({
  // GitHub Pages serves the site from /<repo>/. The deploy workflow sets VITE_BASE.
  base: process.env.VITE_BASE ?? '/',
  plugins: [
    react(),
    {
      name: 'app-name',
      transformIndexHtml: (html) => html.replaceAll('%APP_NAME%', app.name).replaceAll('%APP_TAGLINE%', app.tagline),
    },
  ],
  build: { chunkSizeWarningLimit: 2600 },
  server: { port: 5173, strictPort: true },
  test: { include: ['tests/**/*.test.ts'] },
})
