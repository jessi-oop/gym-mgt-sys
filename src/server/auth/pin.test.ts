import { createExecutionContext } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/d1'
import { beforeEach, describe, expect, it } from 'vitest'
import { AuditRepo } from '../audit/audit.repo'
import { auditLog, settings, staff } from '../db/schema'
import { app } from '../index'
import { resolveActor } from './auth.routes'
import { hashPin, isPin, newPinSalt, pinHashesEqual } from './pin'

// Fixed vectors from scripts/seed.sql, independent of the implementation under test.
const maria = {
  id: 2,
  name: 'Maria',
  email: 'maria@example.com',
  kind: 'staff',
  pinSalt: 'c318c4dd6fc1ce1e8b1e08b223241586',
  pinHash: 'd44b65568ab648f0a337326a7bcb7e66dab0cc26326f7229cc766d3082f3f2e8',
} as const
const paolo = {
  id: 3,
  name: 'Paolo',
  email: 'paolo@example.com',
  kind: 'staff',
  pinSalt: '90ab4497642060a04a5d48b5432da62a',
  pinHash: 'ca43e931ab65d80436f46febad872b498ad9f1512026bb10415f4ba89b116bdd',
} as const
const owner = { id: 1, name: 'Owner', email: 'owner@example.com', kind: 'owner' } as const
const desk = { id: 4, name: 'Desk', email: 'frontdesk@example.com', kind: 'front_desk' } as const

describe('PIN helpers', () => {
  it('generates fresh 16-byte salts in lower-case hex', () => {
    const salt = newPinSalt()
    expect(salt).toMatch(/^[0-9a-f]{32}$/)
    expect(newPinSalt()).not.toBe(salt)
  })

  it('accepts exactly four ASCII digits, including leading zeros', () => {
    expect(isPin('0007')).toBe(true)
    for (const value of ['', '123', '12345', '12a4', '１２３４', ' 1234', '1234\n']) {
      expect(isPin(value)).toBe(false)
    }
  })

  it('matches both seeded hashes and rejects different or truncated hashes', async () => {
    const first = await hashPin(maria.pinSalt, '1234')
    const second = await hashPin(paolo.pinSalt, '5678')
    expect(first).toBe(maria.pinHash)
    expect(second).toBe(paolo.pinHash)
    expect(pinHashesEqual(first, maria.pinHash)).toBe(true)
    expect(pinHashesEqual(first, second)).toBe(false)
    expect(pinHashesEqual(first, first.slice(1))).toBe(false)
  })
})

const setting = { key: 'pin_test', value: 'saved' }
app.post('/__test/write', resolveActor, async (c) => {
  const db = drizzle(c.env.DB)
  const audit = new AuditRepo(db)
  const entry = audit.entry({
    actorType: 'staff',
    ...c.var.actor,
    action: 'settings.create',
    entityType: 'settings',
    entityId: setting.key,
    after: setting,
  })
  await audit.batch([db.insert(settings).values(setting)], entry)
  return c.json({ loginKind: c.var.staff.kind })
})

function write(email: string, headers: Record<string, string> = {}) {
  return app.request(
    '/api/__test/write',
    { method: 'POST', headers },
    { ...env, ENVIRONMENT: 'local', DEV_IDENTITY_EMAIL: email },
    createExecutionContext(),
  )
}

const atDesk = (id: number | string, pin: string) =>
  write(desk.email, { 'X-Actor-Id': String(id), 'X-Actor-Pin': pin })

async function denied(res: Response, code: 'pin_required' | 'pin_invalid' | 'pin_locked') {
  expect(res.status).toBe(code === 'pin_locked' ? 423 : 401)
  expect(await res.json()).toMatchObject({ error: { code } })
  expect(await drizzle(env.DB).select().from(settings)).toEqual([])
}

function person(id: number) {
  return drizzle(env.DB).select().from(staff).where(eq(staff.id, id)).get()
}

function events(action: string) {
  return drizzle(env.DB).select().from(auditLog).where(eq(auditLog.action, action))
}

async function expectWrite(res: Response, actorId: number, viaId: number | null) {
  expect(res.status).toBe(200)
  expect(await drizzle(env.DB).select().from(settings)).toEqual([setting])
  expect(await events('settings.create')).toMatchObject([{ actorType: 'staff', actorId, viaId }])
}

describe('resolveActor', () => {
  beforeEach(async () => {
    const db = drizzle(env.DB)
    await db.batch([
      db.delete(auditLog),
      db.delete(settings),
      db.delete(staff),
      db.insert(staff).values([owner, maria, paolo, desk]),
    ])
  })

  it.each([owner, maria])('uses the personal $kind login without a PIN', async (login) => {
    await expectWrite(await write(login.email), login.id, null)
  })

  it('ignores actor headers on a personal login even when its PIN is locked', async () => {
    await drizzle(env.DB)
      .update(staff)
      .set({ pinLockedAt: '2026-01-01 00:00:00' })
      .where(eq(staff.id, maria.id))
    const res = await write(maria.email, { 'X-Actor-Id': String(paolo.id), 'X-Actor-Pin': '5678' })
    await expectWrite(res, maria.id, null)
  })

  it('requires both headers on every front-desk write', async () => {
    await denied(await write(desk.email), 'pin_required')
    await denied(await write(desk.email, { 'X-Actor-Id': '2' }), 'pin_required')
    await denied(await write(desk.email, { 'X-Actor-Pin': '1234' }), 'pin_required')
    expect((await person(maria.id))?.pinFailedCount).toBe(0)
  })

  it('rejects malformed or unknown IDs, people without a PIN, inactive staff and the desk itself', async () => {
    const db = drizzle(env.DB)
    await db.update(staff).set({ active: false }).where(eq(staff.id, maria.id))
    await db
      .update(staff)
      .set({ pinHash: maria.pinHash, pinSalt: maria.pinSalt })
      .where(eq(staff.id, desk.id))
    for (const id of ['3.0', '3x', '3e0', 999, owner.id, maria.id, desk.id]) {
      await denied(await atDesk(id, typeof id === 'string' ? '5678' : '1234'), 'pin_invalid')
    }
    expect(await db.select().from(auditLog)).toEqual([])
  })

  it('attributes a write to the PIN holder via the desk and does not remember the PIN', async () => {
    await expectWrite(await atDesk(maria.id, '1234'), maria.id, desk.id)
    const next = await write(desk.email)
    expect(next.status).toBe(401)
    expect(await next.json()).toMatchObject({ error: { code: 'pin_required' } })
  })

  it('accepts an owner PIN without changing front-desk permissions', async () => {
    const pinSalt = newPinSalt()
    await drizzle(env.DB)
      .update(staff)
      .set({ pinSalt, pinHash: await hashPin(pinSalt, '0007') })
      .where(eq(staff.id, owner.id))
    const res = await atDesk(owner.id, '0007')
    await expectWrite(res, owner.id, desk.id)
    expect(await res.json()).toEqual({ loginKind: 'front_desk' })
  })

  it('resets consecutive failures on success and counts malformed PINs as failures', async () => {
    await denied(await atDesk(paolo.id, '1234'), 'pin_invalid')
    expect((await person(paolo.id))?.pinFailedCount).toBe(1)
    await denied(await atDesk(paolo.id, '56a8'), 'pin_invalid')
    expect((await person(paolo.id))?.pinFailedCount).toBe(2)
    await expectWrite(await atDesk(paolo.id, '5678'), paolo.id, desk.id)
    expect(await person(paolo.id)).toMatchObject({ pinFailedCount: 0, pinLockedAt: null })
  })

  it('locks only the named person on failure five and rejects later attempts without relocking', async () => {
    for (let count = 1; count <= 4; count++) {
      await denied(await atDesk(maria.id, '0000'), 'pin_invalid')
      expect(await person(maria.id)).toMatchObject({ pinFailedCount: count, pinLockedAt: null })
    }
    expect(await events('staff.pin_locked')).toEqual([])
    await denied(await atDesk(maria.id, '0000'), 'pin_locked')
    const locked = await person(maria.id)
    expect(locked).toMatchObject({ pinFailedCount: 5, pinLockedAt: expect.any(String) })
    await denied(await atDesk(maria.id, '1234'), 'pin_locked')
    await denied(await atDesk(maria.id, '0000'), 'pin_locked')
    expect(await person(maria.id)).toEqual(locked)
    expect(await events('staff.pin_locked')).toMatchObject([
      {
        actorType: 'system',
        actorId: null,
        viaId: desk.id,
        entityType: 'staff',
        entityId: String(maria.id),
        beforeJson: { pinFailedCount: 4, pinLockedAt: null },
        afterJson: { pinFailedCount: 5, pinLockedAt: locked?.pinLockedAt },
      },
    ])
    const log = JSON.stringify(await drizzle(env.DB).select().from(auditLog))
    expect(log).not.toContain(maria.pinHash)
    expect(log).not.toContain(maria.pinSalt)
    await expectWrite(await atDesk(paolo.id, '5678'), paolo.id, desk.id)
  })

  it('counts simultaneous failures once each and logs just one lock', async () => {
    const attempts = await Promise.all(Array.from({ length: 6 }, () => atDesk(maria.id, '0000')))
    expect(attempts.map((res) => res.status).sort()).toEqual([401, 401, 401, 401, 423, 423])
    expect((await person(maria.id))?.pinFailedCount).toBe(5)
    expect(await events('staff.pin_failed')).toHaveLength(4)
    expect(await events('staff.pin_locked')).toHaveLength(1)
  })

  it('rolls back the lock when the audit insert fails', async () => {
    await drizzle(env.DB).update(staff).set({ pinFailedCount: 4 }).where(eq(staff.id, maria.id))
    await env.DB.prepare(
      `CREATE TRIGGER fail_lock BEFORE INSERT ON audit_log
      WHEN NEW.action = 'staff.pin_locked' BEGIN SELECT RAISE(ABORT, 'audit failed'); END`,
    ).run()
    try {
      expect((await atDesk(maria.id, '0000')).status).toBe(500)
      expect(await person(maria.id)).toMatchObject({ pinFailedCount: 4, pinLockedAt: null })
      expect(await events('staff.pin_locked')).toEqual([])
    } finally {
      await env.DB.prepare('DROP TRIGGER fail_lock').run()
    }
  })
})
