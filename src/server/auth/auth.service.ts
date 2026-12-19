import type { AuditRepo } from '../audit/audit.repo'
import { AppError } from '../errors'
import { identityEmail, type AccessConfig } from './access'
import type { AuthRepo } from './auth.repo'
import { hashPin, isPin, pinHashesEqual } from './pin'

const failureLimit = 5

export class AuthService {
  private readonly repo: AuthRepo
  private readonly config: AccessConfig
  private readonly audit: AuditRepo

  constructor(repo: AuthRepo, config: AccessConfig, audit: AuditRepo) {
    this.repo = repo
    this.config = config
    this.audit = audit
  }

  async authenticate(hostname: string, assertion?: string, devOverride?: string) {
    const email = await identityEmail(this.config, hostname, assertion, devOverride)
    const staff = await this.repo.activeByEmail(email)
    if (!staff) throw new AppError(403, 'not_staff', 'Not authorised')
    return staff
  }

  async resolveActor(
    login: Awaited<ReturnType<AuthService['authenticate']>>,
    actorHeader?: string,
    pin?: string,
  ) {
    if (login.kind !== 'front_desk') return { actorId: login.id, viaId: null }
    if (!actorHeader || !pin) throw new AppError(401, 'pin_required', 'Staff ID and PIN required')

    const actorId = Number(actorHeader)
    const invalid = new AppError(401, 'pin_invalid', 'Invalid staff ID or PIN')
    const locked = new AppError(423, 'pin_locked', 'PIN locked')
    if (!/^[1-9]\d*$/.test(actorHeader) || !Number.isSafeInteger(actorId)) throw invalid

    for (;;) {
      const person = await this.repo.pinById(actorId)
      if (!person?.pinHash || !person.pinSalt) throw invalid
      const { pinHash, pinSalt, pinFailedCount, pinLockedAt } = person
      if (pinLockedAt !== null) throw locked

      const valid = isPin(pin) && pinHashesEqual(await hashPin(pinSalt, pin), pinHash)
      if (valid && pinFailedCount === 0) break

      const lock = !valid && pinFailedCount + 1 >= failureLimit
      const after = {
        pinFailedCount: valid ? 0 : pinFailedCount + 1,
        pinLockedAt: lock ? new Date().toISOString().slice(0, 19).replace('T', ' ') : null,
      }
      const change = this.repo.updatePinAttempts(
        actorId,
        { pinHash, pinSalt, pinFailedCount },
        after,
      )
      const event = this.audit.entry(
        {
          // A failed attempt does not establish the identity of the person at the desk.
          actorType: valid ? 'staff' : 'system',
          actorId: valid ? actorId : null,
          viaId: login.id,
          action: valid
            ? 'staff.pin_failures_cleared'
            : lock
              ? 'staff.pin_locked'
              : 'staff.pin_failed',
          entityType: 'staff',
          entityId: String(actorId),
          before: { pinFailedCount, pinLockedAt },
          after,
        },
        { onlyIfChanged: true },
      )
      const [updated] = await this.audit.batch([change], event)
      if (!updated.length) continue // Another request changed the PIN state. Recheck it.
      if (lock) throw locked
      if (!valid) throw invalid
      break
    }
    return { actorId, viaId: login.id }
  }
}
