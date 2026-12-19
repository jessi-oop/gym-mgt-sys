import { and, eq, isNull, sql } from 'drizzle-orm'
import type { DrizzleD1Database } from 'drizzle-orm/d1'
import { devices } from '../db/schema'

const summary = {
  id: devices.id,
  name: devices.name,
  createdAt: devices.createdAt,
  lastSeenAt: devices.lastSeenAt,
  revoked: sql<number>`${devices.revokedAt} is not null`.mapWith(Boolean),
}

export class DevicesRepo {
  private readonly db: DrizzleD1Database

  constructor(db: DrizzleD1Database) {
    this.db = db
  }

  list() {
    return this.db.select(summary).from(devices).orderBy(devices.name, devices.id)
  }

  byId(id: number) {
    return this.db.select(summary).from(devices).where(eq(devices.id, id)).get()
  }

  insert(data: Pick<typeof devices.$inferInsert, 'name' | 'createdBy' | 'tokenHash'>) {
    return this.db.insert(devices).values(data).returning(summary)
  }

  insertedId() {
    return sql`cast(last_insert_rowid() as text)`
  }

  revoke(id: number) {
    return this.db
      .update(devices)
      .set({ revokedAt: sql`CURRENT_TIMESTAMP` })
      .where(and(eq(devices.id, id), isNull(devices.revokedAt)))
      .returning(summary)
  }

  activeByHash(hash: string) {
    const { id, name, lastSeenAt } = devices
    return this.db
      .select({ id, name, lastSeenAt })
      .from(devices)
      .where(and(eq(devices.tokenHash, hash), isNull(devices.revokedAt)))
      .get()
  }

  markSeen(id: number, previous: string | null) {
    return this.db
      .update(devices)
      .set({ lastSeenAt: sql`CURRENT_TIMESTAMP` })
      .where(
        and(
          eq(devices.id, id),
          isNull(devices.revokedAt),
          previous === null ? isNull(devices.lastSeenAt) : eq(devices.lastSeenAt, previous),
        ),
      )
      .run()
  }
}
