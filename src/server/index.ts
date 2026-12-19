import { Hono } from 'hono'
import { notFound, onError } from './errors'
import { buildServices, type AppEnv } from './services'

export const app = new Hono<AppEnv>().basePath('/api')

app.onError(onError)
app.notFound(notFound)
app.use(async (c, next) => {
  c.set('services', buildServices(c.env, c.executionCtx))
  await next()
})

app.get('/health', (c) => c.json({ ok: true }))

export default app satisfies ExportedHandler<Env>
