import type { ExecutionContext } from 'hono'

/** Per-request services. Later tasks add repos and services here, built from `env` and `ctx`. */
export type Services = Record<string, never>

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- placeholder until later tasks add services
export const buildServices = (_env: Env, _ctx: ExecutionContext): Services => ({})

export type AppEnv = { Bindings: Env; Variables: { services: Services } }
