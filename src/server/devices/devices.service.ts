import { base64url } from 'jose'
import type { CreateDevice } from '../../shared/devices'
import type { AuditRepo } from '../audit/audit.repo'
import type { AuthService } from '../auth/auth.service'
import { AppError } from '../errors'
import type { DevicesRepo } from './devices.repo'

type Actor = Awaited<ReturnType<AuthService['resolveActor']>>
const lastSeenIntervalMs = 5 * 60_000

async function hashToken(token: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export class DevicesService {
  private readonly repo: DevicesRepo
  private readonly audit: AuditRepo

  constructor(repo: DevicesRepo, audit: AuditRepo) {
    this.repo = repo
    this.audit = audit
  }

  list() {
    return this.repo.list()
  }

  async create(actor: Actor, { name }: CreateDevice) {
    const token = base64url.encode(crypto.getRandomValues(new Uint8Array(32)))
    const tokenHash = await hashToken(token)
    const change = this.repo.insert({ name, createdBy: actor.actorId, tokenHash })
    const entry = this.audit.entry({
      actorType: 'staff',
      ...actor,
      action: 'device.create',
      entityType: 'device',
      entityId: this.repo.insertedId(),
      after: { name, revoked: false },
    })
    const [[created]] = await this.audit.batch([change], entry)
    return { ...created, token }
  }

  async revoke(actor: Actor, id: number) {
    const device = await this.repo.byId(id)
    if (!device) throw new AppError(404, 'not_found', 'Device not found')
    if (device.revoked) return device

    const entry = this.audit.entry(
      {
        actorType: 'staff',
        ...actor,
        action: 'device.revoke',
        entityType: 'device',
        entityId: String(id),
        before: { name: device.name, revoked: false },
        after: { name: device.name, revoked: true },
      },
      { onlyIfChanged: true },
    )
    const [[updated]] = await this.audit.batch([this.repo.revoke(id)], entry)
    // A concurrent revoke may have already made the change.
    return updated ?? { ...device, revoked: true }
  }

  async authenticate(token?: string) {
    const denied = new AppError(401, 'unauthenticated', 'Device authentication required')
    if (!token) throw denied
    const hash = await hashToken(token)
    const device = await this.repo.activeByHash(hash)
    if (!device) throw denied

    const { id, name, lastSeenAt } = device
    const cutoff = new Date(Date.now() - lastSeenIntervalMs)
      .toISOString()
      .slice(0, 19)
      .replace('T', ' ')
    if (lastSeenAt === null || lastSeenAt < cutoff) {
      // A concurrent ping may already have refreshed this timestamp.
      await this.repo.markSeen(id, lastSeenAt)
    }
    return { id, name }
  }
}
