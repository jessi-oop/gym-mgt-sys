import { and, desc, eq, gte, lt, type SQL } from 'drizzle-orm'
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

  entry({ before, after, ...fields }: AuditEntry) {
    return this.db.insert(auditLog).values({
      ...fields,
      beforeJson: snapshot(before),
      afterJson: snapshot(after),
    })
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
