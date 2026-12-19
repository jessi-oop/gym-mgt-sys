import { Hono } from 'hono'
import { auditRoutes } from './audit/audit.routes'
import { authRoutes, requireStaff } from './auth/auth.routes'
import { devicesRoutes, requireDevice, stationRoutes } from './devices/devices.routes'
import { AppError, notFound, onError } from './errors'
import { buildServices, type AppEnv } from './services'
import { staffRoutes } from './staff/staff.routes'

export const app = new Hono<AppEnv>().basePath('/api')

app.onError(onError)
app.notFound(notFound)
app.use(async (c, next) => {
  c.set('services', buildServices(c.env))
  await next()
})
app.use((c, next) => {
  if (c.req.path.startsWith('/api/station/')) return requireDevice(c, next)
  // A station token must never fall through to a local dev identity or public health check.
  if (/^Bearer\s/i.test(c.req.header('Authorization') ?? '')) {
    throw new AppError(401, 'unauthenticated', 'Device credentials require a station route')
  }
  return c.req.path === '/api/health' ? next() : requireStaff(c, next)
})

app.get('/health', (c) => c.json({ ok: true }))
app.route('/', authRoutes)
app.route('/', auditRoutes)
app.route('/staff', staffRoutes)
app.route('/devices', devicesRoutes)
app.route('/station', stationRoutes)

export default app satisfies ExportedHandler<Env>
