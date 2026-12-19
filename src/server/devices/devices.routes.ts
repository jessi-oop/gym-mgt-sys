import { Hono, type MiddlewareHandler } from 'hono'
import { createDevice, deviceParams, revokeDevice } from '../../shared/devices'
import { requireOwner, resolveActor } from '../auth/auth.routes'
import type { AppEnv } from '../services'
import { validate } from '../validate'

export const devicesRoutes = new Hono<AppEnv>()
  .use('*', requireOwner)
  .get('/', async (c) => c.json(await c.var.services.devices.list()))
  .post('/', resolveActor, validate('json', createDevice), async (c) => {
    const created = await c.var.services.devices.create(c.var.actor, c.req.valid('json'))
    c.header('Cache-Control', 'no-store')
    return c.json(created, 201)
  })
  .post(
    '/:id/revoke',
    resolveActor,
    validate('param', deviceParams),
    validate('json', revokeDevice),
    async (c) => c.json(await c.var.services.devices.revoke(c.var.actor, c.req.valid('param').id)),
  )

export const requireDevice: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = c.req.header('Authorization')?.match(/^Bearer +([A-Za-z0-9_-]{43})$/i)?.[1]
  c.set('device', await c.var.services.devices.authenticate(token))
  c.header('Cache-Control', 'no-store')
  await next()
}

export const stationRoutes = new Hono<AppEnv>().get('/ping', (c) =>
  c.json({ deviceName: c.var.device.name }),
)
