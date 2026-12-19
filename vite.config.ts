import { cloudflare } from '@cloudflare/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // E2E (playwright.config.ts) gets its own local D1, reset each run, apart from the dev database,
    // and sets ENVIRONMENT=local itself so it doesn't depend on a developer's .dev.vars.
    cloudflare(
      process.env.E2E
        ? {
            persistState: { path: '.wrangler/e2e' },
            inspectorPort: false,
            config: { vars: { ENVIRONMENT: 'local' } },
          }
        : {},
    ),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src/client', import.meta.url)) } },
})
