import { sql } from 'drizzle-orm'
import { check, index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'

// Timestamps are UTC, stored as SQLite's 'YYYY-MM-DD HH:MM:SS'.
const createdAt = () =>
  text('created_at')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`)

export const staff = sqliteTable(
  'staff',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    name: text('name').notNull(),
    // Stored lower-case; the index on lower(email) also rejects case-only duplicates.
    email: text('email').notNull(),
    kind: text('kind', { enum: ['owner', 'staff', 'front_desk'] }).notNull(),
    pinHash: text('pin_hash'),
    pinSalt: text('pin_salt'),
    pinFailedCount: integer('pin_failed_count').notNull().default(0),
    pinLockedAt: text('pin_locked_at'),
    active: integer('active', { mode: 'boolean' }).notNull().default(true),
    createdAt: createdAt(),
    updatedAt: text('updated_at')
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => [
    uniqueIndex('staff_email_unique').on(sql`lower(${t.email})`),
    check('staff_kind_check', sql`${t.kind} in ('owner', 'staff', 'front_desk')`),
  ],
)

export const devices = sqliteTable('devices', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  createdBy: integer('created_by')
    .notNull()
    .references(() => staff.id),
  revokedAt: text('revoked_at'),
  lastSeenAt: text('last_seen_at'),
  createdAt: createdAt(),
})

// Append-only: no update or delete path is ever written for this table.
export const auditLog = sqliteTable(
  'audit_log',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    actorType: text('actor_type', { enum: ['staff', 'device', 'system'] }).notNull(),
    actorId: integer('actor_id'),
    viaId: integer('via_id'),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id'),
    beforeJson: text('before_json', { mode: 'json' }),
    afterJson: text('after_json', { mode: 'json' }),
    createdAt: createdAt(),
  },
  (t) => [
    index('audit_log_created_at_idx').on(t.createdAt),
    index('audit_log_actor_idx').on(t.actorId),
    check('audit_log_actor_type_check', sql`${t.actorType} in ('staff', 'device', 'system')`),
  ],
)

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
})
