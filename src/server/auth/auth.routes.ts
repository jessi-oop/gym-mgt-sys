import { Hono, type MiddlewareHandler } from 'hono'
import { AppError } from '../errors'
import type { AppEnv } from '../services'

export const requireStaff: MiddlewareHandler<AppEnv> = async (c, next) => {
  const assertion = c.req.header('Cf-Access-Jwt-Assertion')
  const devOverride = c.req.header('X-Dev-Identity')
  c.set(
    'staff',
    await c.var.services.auth.authenticate(new URL(c.req.url).hostname, assertion, devOverride),
  )
  await next()
}

export const requireOwner: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.var.staff?.kind !== 'owner') throw new AppError(403, 'not_owner', 'Owner required')
  await next()
}

export const resolveActor: MiddlewareHandler<AppEnv> = async (c, next) => {
  const actor = await c.var.services.auth.resolveActor(
    c.var.staff,
    c.req.header('X-Actor-Id'),
    c.req.header('X-Actor-Pin'),
  )
  c.set('actor', actor)
  await next()
}

export const authRoutes = new Hono<AppEnv>().get('/me', (c) => c.json(c.var.staff))
