import { Hono } from 'hono'
import { auditQuery } from '../../shared/audit'
import { requireOwner } from '../auth/auth.routes'
import type { AppEnv } from '../services'
import { validate } from '../validate'

export const auditRoutes = new Hono<AppEnv>().get(
  '/audit',
  requireOwner,
  validate('query', auditQuery),
  async (c) => c.json(await c.var.services.audit.list(c.req.valid('query'))),
)
