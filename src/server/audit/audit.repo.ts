import { and, desc, eq, gte, lt, sql, type SQL } from 'drizzle-orm'
import type { BatchItem } from 'drizzle-orm/batch'
import type { DrizzleD1Database } from 'drizzle-orm/d1'
import { auditLog } from '../db/schema'

type AuditEntry = {
  actorType: typeof auditLog.$inferInsert.actorType
  actorId: number | null
  viaId?: number | null
  action: string
  entityType: string
  entityId: string | SQL | null
  before?: Record<string, unknown> | null
  after?: Record<string, unknown> | null
}

function snapshot(row: AuditEntry['before']): unknown {
  if (!row) return null
  const json = JSON.stringify(row, (key, value) => {
    const normalized = key.toLowerCase().replace(/[_-]/g, '')
    return /^pin$|pinhash|salt|token/.test(normalized) ? undefined : value
  })
  return JSON.parse(json)
}

export class AuditRepo {
  private readonly db: DrizzleD1Database

  constructor(db: DrizzleD1Database) {
    this.db = db
  }

  entry({ before, after, ...fields }: AuditEntry, options?: { onlyIfChanged: boolean }) {
    const beforeJson = snapshot(before)
    const afterJson = snapshot(after)
    const insert = this.db.insert(auditLog)
    if (!options?.onlyIfChanged) return insert.values({ ...fields, beforeJson, afterJson })

    // SQLite changes() refers to the immediately preceding statement in this batch.
    // If a conditional update lost a race, it must leave no audit entry.
    return insert.select(
      this.db
        .select({
          id: sql`null`.as('id'),
          actorType: sql`${fields.actorType}`.as('actorType'),
          actorId: sql`${fields.actorId}`.as('actorId'),
          viaId: sql`${fields.viaId ?? null}`.as('viaId'),
          action: sql`${fields.action}`.as('action'),
          entityType: sql`${fields.entityType}`.as('entityType'),
          entityId: sql`${fields.entityId}`.as('entityId'),
          beforeJson: sql`${beforeJson && JSON.stringify(beforeJson)}`.as('beforeJson'),
          afterJson: sql`${afterJson && JSON.stringify(afterJson)}`.as('afterJson'),
          createdAt: sql`CURRENT_TIMESTAMP`.as('createdAt'),
        })
        .from(sql`(select changes() as changed)`)
        .where(sql`changed > 0`),
    )
  }

  batch<T extends [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]>(
    changes: T,
    entry: ReturnType<AuditRepo['entry']>,
  ) {
    return this.db.batch([...changes, entry] as const)
  }

  list(filters: {
    actor?: number
    action?: string
    fromUtc?: string
    untilUtc?: string
    limit: number
    offset: number
  }) {
    const { actor, action, fromUtc, untilUtc, limit, offset } = filters
    return this.db
      .select()
      .from(auditLog)
      .where(
        and(
          actor ? eq(auditLog.actorType, 'staff') : undefined,
          actor ? eq(auditLog.actorId, actor) : undefined,
          action ? eq(auditLog.action, action) : undefined,
          fromUtc ? gte(auditLog.createdAt, fromUtc) : undefined,
          untilUtc ? lt(auditLog.createdAt, untilUtc) : undefined,
        ),
      )
      .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
      .limit(limit)
      .offset(offset)
  }
}
