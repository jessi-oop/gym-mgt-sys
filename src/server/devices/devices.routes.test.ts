import { createExecutionContext } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { eq, sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/d1'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import { beforeEach, expect, it, vi } from 'vitest'
import { auditLog, devices, staff } from '../db/schema'
import { app } from '../index'

const owner = { id: 1, name: 'Owner', email: 'owner@example.com', kind: 'owner' } as const
const person = { id: 2, name: 'Sam', email: 'sam@example.com', kind: 'staff' } as const
const desk = { id: 3, name: 'Desk', email: 'desk@example.com', kind: 'front_desk' } as const
const name = 'Desk tablet'
const db = () => drizzle(env.DB)

beforeEach(async () => {
  const database = db()
  await database.batch([
    database.delete(auditLog),
    database.delete(devices),
    database.delete(staff),
    database.insert(staff).values([owner, person, desk]),
  ])
})

function manage(method: string, suffix = '', body?: unknown, email: string = owner.email) {
  return app.request(
    '/api/devices' + suffix,
    {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
    { ...env, ENVIRONMENT: 'local', DEV_IDENTITY_EMAIL: email },
    createExecutionContext(),
  )
}

function get(path: string, authorization?: string, email = '', environment = 'local') {
  return app.request(
    '/api' + path,
    { headers: authorization ? { Authorization: authorization } : {} },
    { ...env, ENVIRONMENT: environment, DEV_IDENTITY_EMAIL: email },
    createExecutionContext(),
  )
}

async function create() {
  const res = await manage('POST', '', { name: '  ' + name + '  ' })
  expect(res.status).toBe(201)
  expect(res.headers.get('Cache-Control')).toBe('no-store')
  return res.json<{ id: number; token: string; createdAt: string }>()
}

function events() {
  return db().select().from(auditLog).orderBy(auditLog.id)
}

async function denied(res: Response, status = 401, code = 'unauthenticated') {
  expect(res.status).toBe(status)
  expect(await res.json()).toMatchObject({ error: { code } })
}

it('returns the token only on creation, stores its SHA-256 and audits each owner change once', async () => {
  const created = await create()
  const { id, token } = created
  expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  const tokenHash = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
  const [row] = await db().select().from(devices)
  expect(row).toEqual({
    id,
    name,
    tokenHash,
    createdBy: owner.id,
    createdAt: expect.any(String),
    lastSeenAt: null,
    revokedAt: null,
  })
  const summary = { id, name, createdAt: row.createdAt, lastSeenAt: null, revoked: false }
  expect(created).toEqual({ ...summary, token })
  const list = await manage('GET')
  expect(list.status).toBe(200)
  expect(await list.json()).toEqual([summary])

  const actor = {
    actorType: 'staff',
    actorId: owner.id,
    viaId: null,
    entityType: 'device',
    entityId: String(id),
  }
  const active = { name, revoked: false }
  const creation = { ...actor, action: 'device.create', beforeJson: null, afterJson: active }
  expect(await events()).toMatchObject([creation])

  const revoked = { ...summary, revoked: true }
  const revoke = () => manage('POST', '/' + id + '/revoke')
  const res = await revoke()
  expect(res.status).toBe(200)
  expect(await res.json()).toEqual(revoked)
  const [stored] = await db().select().from(devices)
  expect(stored.revokedAt).toEqual(expect.any(String))
  const repeat = await revoke()
  expect(repeat.status).toBe(200)
  expect(await repeat.json()).toEqual(revoked)
  expect(await db().select().from(devices)).toEqual([stored])
  expect(await (await manage('GET')).json()).toEqual([revoked])
  const log = await events()
  expect(log).toMatchObject([
    creation,
    { ...actor, action: 'device.revoke', beforeJson: active, afterJson: { name, revoked: true } },
  ])
  expect(JSON.stringify(log)).not.toContain(token)
  expect(JSON.stringify(log)).not.toContain(tokenHash)
})

it('throttles last seen without auditing pings and refuses pings after revocation', async () => {
  const { id, token } = await create()
  const ping = () => get('/station/ping', 'Bearer ' + token)
  async function backdateLastSeen(offset: string) {
    const [updated] = await db()
      .update(devices)
      .set({ lastSeenAt: sql`datetime('now', ${offset})` })
      .where(eq(devices.id, id))
      .returning()
    return updated
  }

  const res = await ping()
  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ deviceName: name })
  const [row] = await db().select().from(devices)
  expect(row.lastSeenAt).toEqual(expect.any(String))
  expect(await (await manage('GET')).json()).toEqual([
    { id, name, createdAt: row.createdAt, lastSeenAt: row.lastSeenAt, revoked: false },
  ])

  const recent = await backdateLastSeen('-4 minutes')
  expect((await ping()).status).toBe(200)
  expect(await db().select().from(devices)).toEqual([recent])

  const stale = await backdateLastSeen('-6 minutes')
  expect((await ping()).status).toBe(200)
  const [refreshed] = await db().select().from(devices)
  expect(refreshed.lastSeenAt).toEqual(expect.any(String))
  expect(refreshed.lastSeenAt).not.toBe(stale.lastSeenAt)

  const log = await events()
  expect(log).toMatchObject([{ action: 'device.create' }])
  expect(JSON.stringify(log)).not.toContain(token)
  expect(JSON.stringify(log)).not.toContain(row.tokenHash)
  expect((await manage('POST', '/' + id + '/revoke')).status).toBe(200)
  await denied(await ping())
  expect(await events()).toMatchObject([{ action: 'device.create' }, { action: 'device.revoke' }])
})

it('refuses missing, malformed and unknown station credentials even with a dev identity', async () => {
  const { token } = await create()
  for (const header of [
    undefined,
    token,
    'Basic ' + token,
    'Bearer bogus',
    'Bearer ' + 'A'.repeat(43),
  ]) {
    await denied(await get('/station/ping', header, owner.email))
  }
  expect(await db().select().from(devices)).toMatchObject([{ lastSeenAt: null }])
  expect(await events()).toHaveLength(1)
})

it('does not use a valid staff Access assertion to authenticate the station', async () => {
  const issuer = 'https://station.example.com'
  const audience = 'test-app'
  const pair = await generateKeyPair('RS256')
  const jwk = await exportJWK(pair.publicKey)
  const assertion = await new SignJWT({ email: owner.email })
    .setProtectedHeader({ alg: 'RS256', kid: 'station-test' })
    .setIssuer(issuer)
    .setAudience(audience)
    .setExpirationTime('5m')
    .sign(pair.privateKey)
  vi.stubGlobal('fetch', async () => Response.json({ keys: [{ ...jwk, kid: 'station-test' }] }))
  try {
    const call = (path: string) =>
      app.request(
        path,
        { headers: { 'Cf-Access-Jwt-Assertion': assertion } },
        { ...env, ENVIRONMENT: 'staging', ACCESS_TEAM_DOMAIN: issuer, ACCESS_AUD: audience },
        createExecutionContext(),
      )
    expect((await call('/api/me')).status).toBe(200)
    await denied(await call('/api/station/ping'))
  } finally {
    vi.unstubAllGlobals()
  }
})

it('refuses active and revoked tokens outside the station with or without a local identity', async () => {
  const { id, token } = await create()
  const bearer = 'Bearer ' + token
  async function outsideStation() {
    for (const path of ['/me', '/staff', '/devices', '/audit', '/health']) {
      await denied(await get(path, bearer))
      await denied(await get(path, bearer, '', 'staging'))
      await denied(await get(path, bearer, owner.email))
    }
  }
  await outsideStation()
  expect((await manage('POST', '/' + id + '/revoke')).status).toBe(200)
  await outsideStation()
})

it.each([person, desk])(
  'refuses $kind on all device routes before actor resolution',
  async (login) => {
    await denied(await manage('GET', '', undefined, login.email), 403, 'not_owner')
    await denied(await manage('POST', '', { name }, login.email), 403, 'not_owner')
    await denied(await manage('POST', '/1/revoke', undefined, login.email), 403, 'not_owner')
    expect(await events()).toEqual([])
  },
)

it('rejects invalid names, extra fields, malformed IDs and unknown devices without writes', async () => {
  for (const body of [{}, { name: ' ' }, { name, createdBy: 2 }, { name, token: 'invalid' }]) {
    await denied(await manage('POST', '', body), 400, 'invalid')
  }
  await denied(await manage('POST', '/1x/revoke'), 400, 'invalid')
  await denied(await manage('POST', '/1/revoke', { revoked: false }), 400, 'invalid')
  await denied(await manage('POST', '/1/revoke'), 404, 'not_found')
  expect(await db().select().from(devices)).toEqual([])
  expect(await events()).toEqual([])
})
