import { drizzle } from 'drizzle-orm/d1'
import type { AccessConfig } from './auth/access'
import { AuthRepo } from './auth/auth.repo'
import { AuthService } from './auth/auth.service'

type Bindings = Omit<Env, keyof AccessConfig> & AccessConfig
export const buildServices = (env: Bindings) => ({
  auth: new AuthService(new AuthRepo(drizzle(env.DB)), env),
})
export type Services = ReturnType<typeof buildServices>
export type AppEnv = {
  Bindings: Bindings
  Variables: { services: Services; staff: Awaited<ReturnType<AuthService['authenticate']>> }
}
