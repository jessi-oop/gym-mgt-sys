import { defineConfig, devices } from '@playwright/test'

const port = 5174

export default defineConfig({
  testDir: './e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // One shared database: specs run one at a time.
  workers: 1,
  reporter: 'list',
  use: { baseURL: `http://localhost:${port}`, trace: 'on-first-retry' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // Fresh E2E database (migrations + sample seed) every run, then a dev server on it.
    // Specs pick who is signed in with the local-only X-Dev-Identity header (e2e/identity.ts).
    command: `npm run e2e:db && npx vite --port ${port} --strictPort`,
    env: { E2E: '1' },
    url: `http://localhost:${port}/api/health`,
    // Never reuse: a running server would skip the database reset.
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
