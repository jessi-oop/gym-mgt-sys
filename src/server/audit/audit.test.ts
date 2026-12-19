import { env } from 'cloudflare:workers'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/d1'
import { beforeEach, expect, it } from 'vitest'
import { auditLog, settings } from '../db/schema'
import { AuditRepo } from './audit.repo'
import { manilaMidnight } from './audit.service'

const setting = { key: 'audit_test', value: 'old' }
const event = {
  actorType: 'staff' as const,
  actorId: 3,
  viaId: 4,
  action: 'settings.edit',
  entityType: 'settings',
  entityId: setting.key,
}

// D1 is shared by every test in this file, so each test starts from empty tables.
beforeEach(() =>
  env.DB.batch(['audit_log', 'settings'].map((t) => env.DB.prepare(`DELETE FROM ${t}`))),
)

it('converts Manila day boundaries to UTC across a leap day', () => {
  expect(manilaMidnight('2028-03-01')).toBe('2028-02-29 16:00:00')
  expect(manilaMidnight('2028-02-28', 1)).toBe('2028-02-28 16:00:00')
})

it('defers the insert and commits one sanitized entry with the changes', async () => {
  const db = drizzle(env.DB)
  const audit = new AuditRepo(db)
  const before = { ...setting, pinHash: 'hash', pinSalt: 'salt', tokenHash: 'hash' }
  const after = {
    value: 'new',
    pin: '1234',
    pin_hash: 'hash',
    pin_salt: 'salt',
    nested: [{ name: 'Tablet', token: 'secret', token_hash: 'hash', deviceToken: 'secret' }],
  }
  const entry = audit.entry({ ...event, before, after })
  expect(await db.select().from(auditLog)).toEqual([])
  await audit.batch(
    [
      db.insert(settings).values(setting),
      db.update(settings).set({ value: after.value }).where(eq(settings.key, setting.key)),
    ],
    entry,
  )
  expect(await db.select().from(settings).where(eq(settings.key, setting.key))).toEqual([
    { key: setting.key, value: 'new' },
  ])
  expect(await db.select().from(auditLog)).toEqual([
    {
      ...event,
      id: expect.any(Number),
      createdAt: expect.any(String),
      beforeJson: setting,
      afterJson: { value: 'new', nested: [{ name: 'Tablet' }] },
    },
  ])
})

it('does not log a failed change', async () => {
  const db = drizzle(env.DB)
  const audit = new AuditRepo(db)
  await db.insert(settings).values(setting)
  const duplicate = db.insert(settings).values(setting)
  await expect(audit.batch([duplicate], audit.entry(event))).rejects.toThrow()
  expect(await db.select().from(auditLog)).toEqual([])
})

it('rolls back the settings change if the audit insert fails', async () => {
  const db = drizzle(env.DB)
  const audit = new AuditRepo(db)
  await db.insert(settings).values(setting)
  const change = db.update(settings).set({ value: 'new' }).where(eq(settings.key, setting.key))
  const invalid = audit.entry({
    ...event,
    // @ts-expect-error Deliberately violate the database actor type check.
    actorType: 'invalid',
  })
  await expect(audit.batch([change], invalid)).rejects.toThrow()
  expect(await db.select().from(settings).where(eq(settings.key, setting.key))).toEqual([setting])
  expect(await db.select().from(auditLog)).toEqual([])
})
