import { createExecutionContext } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/d1'
import { expect, it } from 'vitest'
import { staff } from '../db/schema'
import { app } from '../index'
import { requireOwner, requireStaff } from './auth.routes'

app.get('/__test/owner', requireStaff, requireOwner, (c) => c.json({ ok: true }))
const call = (email: string, path = '/me') =>
  app.request(
    '/api' + path,
    {},
    { ...env, ENVIRONMENT: 'local', DEV_IDENTITY_EMAIL: email },
    createExecutionContext(),
  )

it.each(['owner', 'staff', 'front_desk'] as const)(
  'returns only public fields for %s and checks ownership',
  async (kind) => {
    const email = kind + '@example.com'
    const row = { name: 'Test', email, kind }
    const [{ id }] = await drizzle(env.DB).insert(staff).values(row).returning()
    const res = await call(email.toUpperCase())
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ id, ...row })
    expect((await call(email, '/__test/owner')).status).toBe(kind === 'owner' ? 200 : 403)
  },
)

it('denies missing staff and checks deactivation on the next request', async () => {
  const db = drizzle(env.DB)
  const email = 'person@example.com'
  async function denied() {
    const res = await call(email)
    expect(res.status).toBe(403)
    expect(await res.json()).toMatchObject({ error: { code: 'not_staff' } })
  }
  await denied()
  await db.insert(staff).values({ name: 'Test', email, kind: 'staff' })
  expect((await call(email)).status).toBe(200)
  await db.update(staff).set({ active: false }).where(eq(staff.email, email))
  await denied()
})

it('leaves health public and requires device auth across the station prefix', async () => {
  expect((await call('', '/health')).status).toBe(200)
  expect((await call('unknown@example.com', '/station/probe')).status).toBe(401)
})
