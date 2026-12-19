import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm'
import type { DrizzleD1Database } from 'drizzle-orm/d1'
import type { CreateStaff } from '../../shared/staff'
import { staff } from '../db/schema'

const profile = { name: staff.name, email: staff.email, kind: staff.kind, active: staff.active }
const summary = {
  id: staff.id,
  ...profile,
  hasPin: sql<number>`${staff.pinHash} is not null`.mapWith(Boolean),
  pinLocked: sql<number>`${staff.pinLockedAt} is not null`.mapWith(Boolean),
}

export type StaffProfile = CreateStaff & { active: boolean }
export type StaffChanges = Partial<
  Pick<
    typeof staff.$inferInsert,
    keyof StaffProfile | 'pinHash' | 'pinSalt' | 'pinFailedCount' | 'pinLockedAt'
  >
>

export class StaffRepo {
  private readonly db: DrizzleD1Database

  constructor(db: DrizzleD1Database) {
    this.db = db
  }

  list() {
    return this.db.select(summary).from(staff).orderBy(staff.name, staff.id)
  }

  /** People who can sign a front-desk write: names only, nothing about their account. */
  actors() {
    return this.db
      .select({ id: staff.id, name: staff.name })
      .from(staff)
      .where(
        and(
          eq(staff.active, true),
          inArray(staff.kind, ['owner', 'staff']),
          isNotNull(staff.pinHash),
        ),
      )
      .orderBy(staff.name, staff.id)
  }

  profile(id: number) {
    return this.db.select(profile).from(staff).where(eq(staff.id, id)).get()
  }

  insert(data: StaffProfile) {
    return this.db.insert(staff).values(data).returning(summary)
  }

  // Evaluated by the audit insert immediately following the staff insert in the same batch.
  insertedId() {
    return sql`cast(last_insert_rowid() as text)`
  }

  update(id: number, before: StaffProfile, changes: StaffChanges) {
    // Keep the audit snapshot accurate and never set a PIN after a concurrent switch to front_desk.
    return this.db
      .update(staff)
      .set({ ...changes, updatedAt: sql`CURRENT_TIMESTAMP` })
      .where(
        and(
          eq(staff.id, id),
          eq(staff.name, before.name),
          eq(staff.email, before.email),
          eq(staff.kind, before.kind),
          eq(staff.active, before.active),
        ),
      )
      .returning(summary)
  }
}
