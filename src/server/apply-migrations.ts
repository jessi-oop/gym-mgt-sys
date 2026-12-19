import { applyD1Migrations } from 'cloudflare:test'
import { env } from 'cloudflare:workers'

// Setup files run outside isolated storage, so migrations apply once per test file.
await applyD1Migrations(env.DB, env.TEST_MIGRATIONS)
