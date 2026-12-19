import { Hono } from 'hono'
import { auditRoutes } from './audit/audit.routes'
import { authRoutes, requireStaff } from './auth/auth.routes'
import { notFound, onError } from './errors'
import { buildServices, type AppEnv } from './services'
import { staffRoutes } from './staff/staff.routes'

export const app = new Hono<AppEnv>().basePath('/api')

app.onError(onError)
app.notFound(notFound)
app.use(async (c, next) => {
  c.set('services', buildServices(c.env))
  await next()
})
// Fail closed: every /api route needs a staff identity, except health and station routes (device auth).
app.use((c, next) =>
  c.req.path === '/api/health' || c.req.path.startsWith('/api/station/')
    ? next()
    : requireStaff(c, next),
)

app.get('/health', (c) => c.json({ ok: true }))
app.route('/', authRoutes)
app.route('/', auditRoutes)
app.route('/staff', staffRoutes)

export default app satisfies ExportedHandler<Env>
