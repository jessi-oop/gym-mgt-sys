import { and, eq, sql } from 'drizzle-orm'
import type { DrizzleD1Database } from 'drizzle-orm/d1'
import { staff } from '../db/schema'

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
}
