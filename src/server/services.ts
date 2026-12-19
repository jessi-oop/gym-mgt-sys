import { drizzle } from 'drizzle-orm/d1'
import { AuditRepo } from './audit/audit.repo'
import { AuditService } from './audit/audit.service'
import type { AccessConfig } from './auth/access'
import { AuthRepo } from './auth/auth.repo'
import { AuthService } from './auth/auth.service'
import { DevicesRepo } from './devices/devices.repo'
import { DevicesService } from './devices/devices.service'
import { StaffRepo } from './staff/staff.repo'
import { StaffService } from './staff/staff.service'

type Bindings = Omit<Env, keyof AccessConfig> & AccessConfig
export const buildServices = (env: Bindings) => {
  const db = drizzle(env.DB)
  const audit = new AuditRepo(db)
  return {
    auth: new AuthService(new AuthRepo(db), env, audit),
    audit: new AuditService(audit),
    devices: new DevicesService(new DevicesRepo(db), audit),
    staff: new StaffService(new StaffRepo(db), audit),
  }
}
export type Services = ReturnType<typeof buildServices>
export type AppEnv = {
  Bindings: Bindings
  Variables: {
    services: Services
    staff: Awaited<ReturnType<AuthService['authenticate']>>
    actor: Awaited<ReturnType<AuthService['resolveActor']>>
    device: Awaited<ReturnType<DevicesService['authenticate']>>
  }
}
