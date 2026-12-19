import type { AuditQuery } from '../../shared/audit'
import type { AuditRepo } from './audit.repo'

// Manila is UTC+08:00. Match the UTC timestamp format used by SQLite.
export function manilaMidnight(day: string, daysLater = 0) {
  const instant = new Date(`${day}T00:00:00+08:00`)
  instant.setUTCDate(instant.getUTCDate() + daysLater)
  return instant.toISOString().slice(0, 19).replace('T', ' ')
}

export class AuditService {
  private readonly repo: AuditRepo

  constructor(repo: AuditRepo) {
    this.repo = repo
  }

  async list({ actor, action, from, to, page, pageSize }: AuditQuery) {
    const rows = await this.repo.list({
      actor,
      action,
      fromUtc: from && manilaMidnight(from),
      untilUtc: to && manilaMidnight(to, 1),
      limit: pageSize + 1,
      offset: (page - 1) * pageSize,
    })
    return { items: rows.slice(0, pageSize), page, pageSize, hasMore: rows.length > pageSize }
  }
}
