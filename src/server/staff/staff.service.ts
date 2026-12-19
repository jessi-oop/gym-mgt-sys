import type { CreateStaff, EditStaff } from '../../shared/staff'
import type { AuditRepo } from '../audit/audit.repo'
import type { AuthService } from '../auth/auth.service'
import { hashPin, newPinSalt } from '../auth/pin'
import { AppError } from '../errors'
import type { StaffChanges, StaffProfile, StaffRepo } from './staff.repo'

type Actor = Awaited<ReturnType<AuthService['resolveActor']>>
type StaffAction =
  'staff.update' | 'staff.deactivate' | 'staff.reactivate' | 'staff.pin_set' | 'staff.pin_unlock'

const unlocked = { pinLockedAt: null, pinFailedCount: 0 }

function handleEmailConflict(error: unknown): never {
  // D1 may wrap the SQLite error. Only translate the staff email index violation.
  for (let cause = error; cause instanceof Error; cause = cause.cause) {
    if (
      cause.message.includes('UNIQUE constraint failed') &&
      cause.message.includes('staff_email_unique')
    ) {
      throw new AppError(409, 'email_taken', 'Email already in use')
    }
  }
  throw error
}

export class StaffService {
  private readonly repo: StaffRepo
  private readonly audit: AuditRepo

  constructor(repo: StaffRepo, audit: AuditRepo) {
    this.repo = repo
    this.audit = audit
  }

  list() {
    return this.repo.list()
  }

  actors() {
    return this.repo.actors()
  }

  async create(actor: Actor, data: CreateStaff) {
    const after = { ...data, active: true }
    const entry = this.audit.entry({
      actorType: 'staff',
      ...actor,
      action: 'staff.create',
      entityType: 'staff',
      entityId: this.repo.insertedId(),
      after,
    })
    const [[created]] = await this.audit
      .batch([this.repo.insert(after)], entry)
      .catch(handleEmailConflict)
    return created
  }

  async edit(actor: Actor, id: number, data: EditStaff) {
    const before = await this.getProfile(id)
    if (actor.actorId === id && data.kind && data.kind !== before.kind) {
      throw new AppError(409, 'self_kind_change', 'You cannot change your own account kind')
    }
    if (actor.actorId === id && data.email && data.email !== before.email) {
      throw new AppError(409, 'self_email_change', 'You cannot change your own email')
    }
    const changes =
      data.kind === 'front_desk' ? { ...data, pinHash: null, pinSalt: null, ...unlocked } : data
    return this.update(actor, id, 'staff.update', before, changes)
  }

  async setActive(actor: Actor, id: number, active: boolean) {
    if (!active && actor.actorId === id) {
      throw new AppError(409, 'self_deactivation', 'You cannot deactivate your own account')
    }
    const before = await this.getProfile(id)
    return this.update(actor, id, active ? 'staff.reactivate' : 'staff.deactivate', before, {
      active,
    })
  }

  async setPin(actor: Actor, id: number, pin: string) {
    const before = await this.getPerson(id)
    const pinSalt = newPinSalt()
    const pinHash = await hashPin(pinSalt, pin)
    return this.update(actor, id, 'staff.pin_set', before, { pinHash, pinSalt, ...unlocked })
  }

  async unlockPin(actor: Actor, id: number) {
    return this.update(actor, id, 'staff.pin_unlock', await this.getPerson(id), unlocked)
  }

  private async getProfile(id: number) {
    const profile = await this.repo.profile(id)
    if (!profile) throw new AppError(404, 'not_found', 'Staff account not found')
    return profile
  }

  private async getPerson(id: number) {
    const profile = await this.getProfile(id)
    if (profile.kind === 'front_desk') {
      throw new AppError(409, 'front_desk_pin', 'Front-desk accounts cannot have a PIN')
    }
    return profile
  }

  private async update(
    actor: Actor,
    id: number,
    action: StaffAction,
    before: StaffProfile,
    changes: StaffChanges,
  ) {
    // Only the profile enters the log, even when the write changes credentials.
    const { name, email, kind, active } = { ...before, ...changes }
    const entry = this.audit.entry(
      {
        actorType: 'staff',
        ...actor,
        action,
        entityType: 'staff',
        entityId: String(id),
        before,
        after: { name, email, kind, active },
      },
      { onlyIfChanged: true },
    )
    const change = this.repo.update(id, before, changes)
    const [[updated]] = await this.audit.batch([change], entry).catch(handleEmailConflict)
    if (!updated)
      throw new AppError(409, 'staff_changed', 'Staff account changed, reload and try again')
    return updated
  }
}
