import { env } from 'cloudflare:workers'
import { expect, it } from 'vitest'

it('migrations create the four foundation tables', async () => {
  const { results } = await env.DB.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name != 'd1_migrations' ORDER BY name",
  ).all<{ name: string }>()
  expect(results.map((r) => r.name)).toEqual(['audit_log', 'devices', 'settings', 'staff'])
})

it('staff email is unique regardless of case', async () => {
  const insert = env.DB.prepare("INSERT INTO staff (name, email, kind) VALUES (?, ?, 'staff')")
  await insert.bind('Ana', 'ana@example.com').run()
  await expect(insert.bind('Ana Two', 'ANA@Example.com').run()).rejects.toThrow(/UNIQUE/)
})
