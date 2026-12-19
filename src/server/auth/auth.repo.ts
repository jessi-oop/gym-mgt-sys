import { and, eq, inArray, isNull, sql } from 'drizzle-orm'
import type { DrizzleD1Database } from 'drizzle-orm/d1'
import { staff } from '../db/schema'

function activePerson(id: number) {
  return and(eq(staff.id, id), eq(staff.active, true), inArray(staff.kind, ['owner', 'staff']))
}

export class AuthRepo {
  private readonly db: DrizzleD1Database
  constructor(db: DrizzleD1Database) {
    this.db = db
  }

  activeByEmail(email: string) {
    const { id, name, kind } = staff
    return this.db
      .select({ id, name, email: staff.email, kind })
      .from(staff)
      .where(and(eq(sql`lower(${staff.email})`, email), eq(staff.active, true)))
      .get()
  }

  pinById(id: number) {
    const { pinHash, pinSalt, pinFailedCount, pinLockedAt } = staff
    return this.db
      .select({ pinHash, pinSalt, pinFailedCount, pinLockedAt })
      .from(staff)
      .where(activePerson(id))
      .get()
  }

  // A concurrent attempt or PIN change must invalidate the previous read.
  updatePinAttempts(
    id: number,
    previous: { pinHash: string; pinSalt: string; pinFailedCount: number },
    next: { pinFailedCount: number; pinLockedAt: string | null },
  ) {
    return this.db
      .update(staff)
      .set({ ...next, updatedAt: sql`CURRENT_TIMESTAMP` })
      .where(
        and(
          activePerson(id),
          isNull(staff.pinLockedAt),
          eq(staff.pinFailedCount, previous.pinFailedCount),
          eq(staff.pinHash, previous.pinHash),
          eq(staff.pinSalt, previous.pinSalt),
        ),
      )
      .returning({ id: staff.id })
  }
}
