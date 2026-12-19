import { createExecutionContext } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/d1'
import { assert, beforeEach, expect, it } from 'vitest'
import { resolveActor } from '../auth/auth.routes'
import { hashPin } from '../auth/pin'
import { auditLog, staff } from '../db/schema'
import { app } from '../index'

const owner = { id: 1, name: 'Owner', email: 'owner@example.com', kind: 'owner' } as const
const person = { id: 2, name: 'Sam', email: 'sam@example.com', kind: 'staff' } as const
const desk = { id: 3, name: 'Desk', email: 'desk@example.com', kind: 'front_desk' } as const
const newcomer = { name: 'Alex', email: 'alex@example.com', kind: 'staff' } as const
const noPin = { hasPin: false, pinLocked: false }
const sam = { ...person, active: true, ...noPin }
const locked = { pinFailedCount: 5, pinLockedAt: '2026-01-01 00:00:00' }
const db = () => drizzle(env.DB)

beforeEach(async () => {
  const database = db()
  await database.batch([
    database.delete(auditLog),
    database.delete(staff),
    database.insert(staff).values([owner, person, desk]),
  ])
})

// Exercise the same actor middleware as a front-desk write, without adding a production route.
app.post('/__test/staff-actor', resolveActor, (c) => c.json(c.var.actor))

async function request(
  method: string,
  path: string,
  body?: unknown,
  email: string = owner.email,
  headers: Record<string, string> = {},
) {
  return app.request(
    '/api' + path,
    {
      method,
      headers: body === undefined ? headers : { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
    { ...env, ENVIRONMENT: 'local', DEV_IDENTITY_EMAIL: email },
    createExecutionContext(),
  )
}

function atDesk(pin: string) {
  return request('POST', '/__test/staff-actor', undefined, desk.email, {
    'X-Actor-Id': String(person.id),
    'X-Actor-Pin': pin,
  })
}

function events() {
  return db().select().from(auditLog).orderBy(auditLog.id)
}

function stored(id: number) {
  return db().select().from(staff).where(eq(staff.id, id)).get()
}

async function denied(res: Response, status: number, code: string) {
  expect(res.status).toBe(status)
  expect(await res.json()).toMatchObject({ error: { code } })
}

type Summary = Pick<typeof staff.$inferSelect, 'id' | 'name' | 'email' | 'kind' | 'active'> &
  typeof noPin

function profile({ name, email, kind, active }: Summary) {
  return { name, email, kind, active }
}

async function expectChange(
  send: () => Promise<Response>,
  action: string,
  before: Summary | null,
  after: Summary,
) {
  const previous = await events()
  const res = await send()
  expect(res.status).toBe(before ? 200 : 201)
  const result = await res.json<Summary>()
  expect(result).toEqual(after)
  expect(await stored(result.id)).toMatchObject(profile(after))
  expect(await events()).toEqual([
    ...previous,
    {
      id: expect.any(Number),
      createdAt: expect.any(String),
      actorType: 'staff',
      actorId: owner.id,
      viaId: null,
      action,
      entityType: 'staff',
      entityId: String(result.id),
      beforeJson: before && profile(before),
      afterJson: profile(after),
    },
  ])
  return result
}

it.each([person, desk])('refuses $kind on every route before resolving an actor', async (login) => {
  const routes: [string, string, unknown?][] = [
    ['GET', '/staff'],
    ['POST', '/staff', newcomer],
    ['PATCH', '/staff/2', { name: 'Other' }],
    ['POST', '/staff/2/deactivate'],
    ['POST', '/staff/2/reactivate'],
    ['PUT', '/staff/2/pin', { pin: '0123' }],
    ['POST', '/staff/2/pin/unlock'],
  ]
  for (const [method, path, data] of routes) {
    await denied(await request(method, path, data, login.email), 403, 'not_owner')
  }
  expect(await events()).toEqual([])
})

it('creates and edits accounts with normalized email and a single audit entry per change', async () => {
  const created = await expectChange(
    () => request('POST', '/staff', { ...newcomer, email: '  ALEX@Example.com  ' }),
    'staff.create',
    null,
    { ...newcomer, id: expect.any(Number), active: true, ...noPin },
  )
  const changes = { name: 'Lee', email: 'lee@example.com', kind: 'owner' } as const
  await expectChange(
    () => request('PATCH', '/staff/' + created.id, { ...changes, email: ' Lee@EXAMPLE.com ' }),
    'staff.update',
    created,
    { ...created, ...changes },
  )
})

it('refuses the next authenticated request after deactivation and restores access on reactivation', async () => {
  const me = () => request('GET', '/me', undefined, person.email)
  expect((await me()).status).toBe(200)
  const inactive = { ...sam, active: false }
  await expectChange(
    () => request('POST', '/staff/2/deactivate'),
    'staff.deactivate',
    sam,
    inactive,
  )
  await denied(await me(), 403, 'not_staff')
  await expectChange(
    () => request('POST', '/staff/2/reactivate'),
    'staff.reactivate',
    inactive,
    sam,
  )
  expect((await me()).status).toBe(200)
})

it('sets and resets a PIN with fresh salts, clearing a prior lock on reset', async () => {
  const withPin = { ...sam, hasPin: true }
  const set = (pin: string) => request('PUT', '/staff/2/pin', { pin })
  await expectChange(() => set('0123'), 'staff.pin_set', sam, withPin)
  const first = await stored(person.id)
  assert(first?.pinSalt)
  expect(first.pinSalt).toMatch(/^[a-f0-9]{32}$/)
  expect(first.pinHash).toBe(await hashPin(first.pinSalt, '0123'))
  await db().update(staff).set(locked).where(eq(staff.id, person.id))
  await expectChange(() => set('0042'), 'staff.pin_set', { ...withPin, pinLocked: true }, withPin)
  const second = await stored(person.id)
  assert(second?.pinSalt)
  expect(second.pinSalt).not.toBe(first.pinSalt)
  expect(second.pinHash).toBe(await hashPin(second.pinSalt, '0042'))
  expect(second).toMatchObject({ pinFailedCount: 0, pinLockedAt: null })
  expect((await atDesk('0042')).status).toBe(200)
})

it('lists inactive and locked accounts safely and unlocks the original PIN for front-desk writes', async () => {
  const withPin = { ...sam, hasPin: true }
  await expectChange(
    () => request('PUT', '/staff/2/pin', { pin: '0012' }),
    'staff.pin_set',
    sam,
    withPin,
  )
  await db().update(staff).set(locked).where(eq(staff.id, person.id))
  await db()
    .insert(staff)
    .values({ ...newcomer, active: false })
  await denied(await atDesk('0012'), 423, 'pin_locked')
  const isLocked = { ...withPin, pinLocked: true }
  const list = await request('GET', '/staff')
  expect(list.status).toBe(200)
  expect(await list.json()).toEqual([
    { ...newcomer, id: expect.any(Number), active: false, ...noPin },
    { ...desk, active: true, ...noPin },
    { ...owner, active: true, ...noPin },
    isLocked,
  ])
  expect(await events()).toHaveLength(1)
  await expectChange(
    () => request('POST', '/staff/2/pin/unlock'),
    'staff.pin_unlock',
    isLocked,
    withPin,
  )
  expect(await stored(person.id)).toMatchObject({ pinFailedCount: 0, pinLockedAt: null })
  const res = await atDesk('0012')
  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ actorId: person.id, viaId: desk.id })
})

it('prevents front-desk PINs and removes credentials on conversion to front_desk', async () => {
  await denied(await request('PUT', '/staff/3/pin', { pin: '0000' }), 409, 'front_desk_pin')
  await denied(await request('POST', '/staff/3/pin/unlock'), 409, 'front_desk_pin')
  expect(await events()).toEqual([])
  const withPin = { ...sam, hasPin: true }
  await expectChange(
    () => request('PUT', '/staff/2/pin', { pin: '0001' }),
    'staff.pin_set',
    sam,
    withPin,
  )
  await db().update(staff).set(locked).where(eq(staff.id, person.id))
  await expectChange(
    () => request('PATCH', '/staff/2', { kind: 'front_desk' }),
    'staff.update',
    { ...withPin, pinLocked: true },
    { ...sam, kind: 'front_desk' },
  )
  expect(await stored(person.id)).toMatchObject({
    pinHash: null,
    pinSalt: null,
    pinFailedCount: 0,
    pinLockedAt: null,
  })
})

it('rejects duplicate email on create and edit without writing an audit entry', async () => {
  const email = ' SAM@Example.com '
  await denied(await request('POST', '/staff', { ...newcomer, email }), 409, 'email_taken')
  await denied(await request('PATCH', '/staff/3', { email }), 409, 'email_taken')
  expect(await stored(desk.id)).toMatchObject(desk)
  expect(await events()).toEqual([])
})

it('protects the owner from self-deactivation or a change to their own kind', async () => {
  await denied(await request('POST', '/staff/1/deactivate'), 409, 'self_deactivation')
  await denied(await request('PATCH', '/staff/1', { kind: 'staff' }), 409, 'self_kind_change')
  expect(await stored(owner.id)).toMatchObject({ ...owner, active: true })
  expect(await events()).toEqual([])
})

it('protects the owner login email while allowing another account to change email', async () => {
  const email = 'new@example.com'
  await denied(await request('PATCH', '/staff/1', { email }), 409, 'self_email_change')
  expect(await stored(owner.id)).toMatchObject(owner)
  expect(await events()).toEqual([])
  await expectChange(() => request('PATCH', '/staff/2', { email }), 'staff.update', sam, {
    ...sam,
    email,
  })
})

it('rejects invalid fields, empty edits, malformed IDs and non-four-digit PINs', async () => {
  const invalid: [string, string, unknown][] = [
    ['POST', '/staff', { ...newcomer, name: ' ' }],
    ['POST', '/staff', { ...newcomer, email: 'bad' }],
    ['POST', '/staff', { ...newcomer, kind: 'admin' }],
    ['POST', '/staff', { ...newcomer, pin: '1234' }],
    ['PATCH', '/staff/2', {}],
    ['PATCH', '/staff/2', { active: false }],
    ['PATCH', '/staff/2', { pinHash: 'bad' }],
    ['PATCH', '/staff/2', { email: 'bad' }],
    ['POST', '/staff/2/deactivate', { active: true }],
    ['POST', '/staff/2x/reactivate', {}],
  ]
  for (const pin of [1234, '123', '12345', '１２３４', '1x34', ' 1234']) {
    invalid.push(['PUT', '/staff/2/pin', { pin }])
  }
  for (const [method, path, body] of invalid) {
    const res = await request(method, path, body)
    expect(res.status).toBe(400)
    expect(await res.json()).toMatchObject({
      error: { code: 'invalid', fields: expect.any(Object) },
    })
  }
  expect(await events()).toEqual([])
})

it('does not log a change for a missing account', async () => {
  await denied(await request('PATCH', '/staff/999', { name: 'Missing' }), 404, 'not_found')
  expect(await events()).toEqual([])
})

it.each([owner, person, desk])('lists PIN actors (names only) to a $kind login', async (login) => {
  const pin = { pinHash: 'h', pinSalt: 's' }
  await db().update(staff).set(pin).where(eq(staff.id, owner.id))
  await db().update(staff).set(pin).where(eq(staff.id, person.id))
  await db()
    .update(staff)
    .set({ ...pin, kind: 'front_desk' })
    .where(eq(staff.id, desk.id))
  await db()
    .insert(staff)
    .values([
      { ...newcomer, ...pin, active: false },
      { name: 'Nopin', email: 'nopin@example.com', kind: 'staff' },
    ])
  const res = await request('GET', '/staff/actors', undefined, login.email)
  expect(res.status).toBe(200)
  const actors = await res.json<Record<string, unknown>[]>()
  expect(actors).toEqual([
    { id: owner.id, name: owner.name },
    { id: person.id, name: person.name },
  ])
  for (const actor of actors) expect(Object.keys(actor).sort()).toEqual(['id', 'name'])
})
