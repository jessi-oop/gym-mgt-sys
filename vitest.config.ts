import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'

export default defineConfig(async () => ({
  test: {
    projects: [
      {
        plugins: [
          cloudflareTest({
            wrangler: { configPath: './wrangler.jsonc' },
            miniflare: {
              bindings: {
                TEST_MIGRATIONS: await readD1Migrations('./migrations'),
                // Pinned so a developer's .dev.vars (loaded like `wrangler dev`) can't change test results.
                ENVIRONMENT: 'local',
                DEV_IDENTITY_EMAIL: '',
                ACCESS_TEAM_DOMAIN: '',
                ACCESS_AUD: '',
              },
            },
          }),
        ],
        test: {
          name: 'workers',
          include: ['src/server/**/*.test.ts', 'src/shared/**/*.test.ts'],
          setupFiles: ['./src/server/apply-migrations.ts'],
        },
      },
      // Client code is plain TS with mocked fetch: no DOM or Workers runtime needed.
      { test: { name: 'client', include: ['src/client/**/*.test.ts'], environment: 'node' } },
    ],
  },
}))
