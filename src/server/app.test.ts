import { createExecutionContext } from 'cloudflare:test'
import { env, exports } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { AppError } from './errors'
import { app } from './index'
import { validate } from './validate'

// Test-only routes on the real app, so its onError/notFound handlers are what's tested.
app.post(
  '/__test/validate',
  validate('json', z.object({ name: z.string().min(1), pin: z.string().regex(/^\d{4}$/) })),
  (c) => c.json(c.req.valid('json')),
)
app.get('/__test/app-error', () => {
  throw new AppError(409, 'email_taken', 'Email already in use')
})
app.get('/__test/crash', () => {
  throw new Error('secret internals at db.ts:42')
})

const owner = 'owner@example.com'
const call = async (path: string, init?: RequestInit) => {
  await env.DB.prepare(
    "INSERT OR IGNORE INTO staff (name, email, kind) VALUES ('Owner', ?, 'owner')",
  )
    .bind(owner)
    .run()
  return app.request(
    `http://example.com/api${path}`,
    init,
    { ...env, ENVIRONMENT: 'local', DEV_IDENTITY_EMAIL: owner },
    createExecutionContext(),
  )
}

const postJson = (path: string, body: unknown) =>
  call(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })

describe('error format', () => {
  it('unknown /api route without an identity is 401, not a route probe', async () => {
    const res = await exports.default.fetch('http://example.com/api/nope')
    expect(res.status).toBe(401)
    expect(await res.json()).toMatchObject({ error: { code: 'unauthenticated' } })
  })

  it('unknown /api route is 404 in the error shape', async () => {
    const res = await call('/nope')
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: { code: 'not_found', message: 'Not found' } })
  })

  it('invalid body is 400 invalid with fields', async () => {
    const res = await postJson('/__test/validate', { name: '', pin: '12a' })
    expect(res.status).toBe(400)
    const body = await res.json<{
      error: { code: string; message: string; fields: Record<string, string> }
    }>()
    expect(body.error.code).toBe('invalid')
    expect(body.error.message).toEqual(expect.any(String))
    expect(Object.keys(body.error.fields).sort()).toEqual(['name', 'pin'])
  })

  it('valid body passes through', async () => {
    const res = await postJson('/__test/validate', { name: 'Ana', pin: '1234' })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ name: 'Ana', pin: '1234' })
  })

  it('malformed JSON is 400 in the error shape', async () => {
    const res = await call('/__test/validate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{',
    })
    expect(res.status).toBe(400)
    expect(await res.json()).toMatchObject({ error: { code: 'bad_request' } })
  })

  it('coded app error keeps its status and code', async () => {
    const res = await call('/__test/app-error')
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({
      error: { code: 'email_taken', message: 'Email already in use' },
    })
  })

  it('unhandled error is 500 without stack or message', async () => {
    const res = await call('/__test/crash')
    expect(res.status).toBe(500)
    const text = await res.text()
    expect(JSON.parse(text)).toEqual({
      error: { code: 'internal', message: 'Internal server error' },
    })
    expect(text).not.toMatch(/secret|db\.ts|at /)
  })
})
