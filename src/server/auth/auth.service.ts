import { AppError } from '../errors'
import { identityEmail, type AccessConfig } from './access'
import type { AuthRepo } from './auth.repo'

export class AuthService {
  private readonly repo: AuthRepo
  private readonly config: AccessConfig

  constructor(repo: AuthRepo, config: AccessConfig) {
    this.repo = repo
    this.config = config
  }

  async authenticate(assertion?: string) {
    const email = await identityEmail(this.config, assertion)
    const staff = await this.repo.activeByEmail(email)
    if (!staff) throw new AppError(403, 'not_staff', 'Not authorised')
    return staff
  }
}
