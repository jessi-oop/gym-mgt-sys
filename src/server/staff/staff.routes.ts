import { Hono } from 'hono'
import { createStaff, editStaff, setStaffPin, staffAction, staffParams } from '../../shared/staff'
import { requireOwner, resolveActor } from '../auth/auth.routes'
import type { AppEnv } from '../services'
import { validate } from '../validate'

const target = validate('param', staffParams)
const noFields = validate('json', staffAction)

export const staffRoutes = new Hono<AppEnv>()
  // Registered before requireOwner: the front-desk PIN dialog needs the names. Answers and stops there.
  .get('/actors', async (c) => c.json(await c.var.services.staff.actors()))
  .use('*', requireOwner)
  .get('/', async (c) => c.json(await c.var.services.staff.list()))
  .post('/', resolveActor, validate('json', createStaff), async (c) =>
    c.json(await c.var.services.staff.create(c.var.actor, c.req.valid('json')), 201),
  )
  .patch('/:id', resolveActor, target, validate('json', editStaff), async (c) =>
    c.json(
      await c.var.services.staff.edit(c.var.actor, c.req.valid('param').id, c.req.valid('json')),
    ),
  )
  .post('/:id/deactivate', resolveActor, target, noFields, async (c) =>
    c.json(await c.var.services.staff.setActive(c.var.actor, c.req.valid('param').id, false)),
  )
  .post('/:id/reactivate', resolveActor, target, noFields, async (c) =>
    c.json(await c.var.services.staff.setActive(c.var.actor, c.req.valid('param').id, true)),
  )
  .put('/:id/pin', resolveActor, target, validate('json', setStaffPin), async (c) =>
    c.json(
      await c.var.services.staff.setPin(
        c.var.actor,
        c.req.valid('param').id,
        c.req.valid('json').pin,
      ),
    ),
  )
  .post('/:id/pin/unlock', resolveActor, target, noFields, async (c) =>
    c.json(await c.var.services.staff.unlockPin(c.var.actor, c.req.valid('param').id)),
  )
