import { createExecutionContext } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { drizzle } from 'drizzle-orm/d1'
import { beforeEach, expect, it } from 'vitest'
import { auditLog, staff } from '../db/schema'
import { app } from '../index'

// D1 is shared by every test in this file, so each test starts from empty tables.
beforeEach(() =>
  env.DB.batch(['audit_log', 'staff'].map((t) => env.DB.prepare(`DELETE FROM ${t}`))),
)

async function login(kind: typeof staff.$inferSelect.kind) {
  const email = kind + '@example.com'
  await drizzle(env.DB).insert(staff).values({ name: 'Test', email, kind })
  return (suffix = '', method = 'GET') =>
    app.request(
      '/api/audit' + suffix,
      { method },
      { ...env, ENVIRONMENT: 'local', DEV_IDENTITY_EMAIL: email },
      createExecutionContext(),
    )
}

it.each(['staff', 'front_desk'] as const)('refuses %s access to the log', async (kind) => {
  const call = await login(kind)
  const res = await call()
  expect(res.status).toBe(403)
  expect(await res.json()).toMatchObject({ error: { code: 'not_owner' } })
})

it('filters by staff actor, action and inclusive Manila dates, newest first with stable pages', async () => {
  const call = await login('owner')
  const row = {
    actorType: 'staff' as const,
    actorId: 3,
    action: 'settings.edit',
    entityType: 'settings',
    createdAt: '2027-01-01 15:59:59',
  }
  const [first, second, third] = await drizzle(env.DB)
    .insert(auditLog)
    .values([
      { ...row, createdAt: '2026-12-31 16:00:00' },
      row,
      row,
      { ...row, createdAt: '2026-12-31 15:59:59' },
      { ...row, createdAt: '2027-01-01 16:00:00' },
      { ...row, actorId: 2 },
      { ...row, actorType: 'device' },
      { ...row, action: 'settings.create' },
    ])
    .returning()

  const query = '?actor=3&action=settings.edit&from=2027-01-01&to=2027-01-01&pageSize=2'
  const res = await call(query)
  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ items: [third, second], page: 1, pageSize: 2, hasMore: true })
  const next = await call(query + '&page=2')
  expect(next.status).toBe(200)
  expect(await next.json()).toEqual({ items: [first], page: 2, pageSize: 2, hasMore: false })
})

it('returns an empty default page for an owner', async () => {
  const call = await login('owner')
  const res = await call()
  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ items: [], page: 1, pageSize: 25, hasMore: false })
})

it('exposes no edit or delete route even for an owner', async () => {
  const call = await login('owner')
  for (const method of ['PATCH', 'PUT', 'DELETE']) {
    expect((await call('/1', method)).status).toBe(404)
    expect((await call('', method)).status).toBe(404)
  }
})

it('rejects invalid filters, reversed dates and out-of-range pagination', async () => {
  const call = await login('owner')
  for (const [query, field] of [
    ['actor=abc', 'actor'],
    ['action=', 'action'],
    ['from=2027-02-29', 'from'],
    ['from=2027-01-02&to=2027-01-01', 'to'],
    ['page=0', 'page'],
    ['pageSize=101', 'pageSize'],
  ]) {
    const res = await call('?' + query)
    expect(res.status).toBe(400)
    expect(await res.json()).toMatchObject({
      error: { code: 'invalid', fields: { [field]: expect.any(String) } },
    })
  }
})
