import { createExecutionContext } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import { afterEach, expect, it, vi } from 'vitest'
import { app } from '../index'
import { identityEmail } from './access'

const issuer = 'https://team.example.com'
const config = {
  ENVIRONMENT: 'staging',
  DEV_IDENTITY_EMAIL: 'dev@example.com',
  ACCESS_TEAM_DOMAIN: issuer,
  ACCESS_AUD: 'test-app',
}
afterEach(() => {
  vi.unstubAllGlobals()
})

async function refused(
  headers: Record<string, string>,
  bindings: Record<string, unknown> = config,
  url = 'http://localhost/api/me',
) {
  const res = await app.request(url, { headers }, { ...env, ...bindings }, createExecutionContext())
  expect(res.status).toBe(401)
  expect(await res.json()).toMatchObject({ error: { code: 'unauthenticated' } })
}

it('ignores an unverified email and requires an assertion', async () => {
  await refused({})
  await refused({ 'Cf-Access-Authenticated-User-Email': 'owner@example.com' })
})

it('only allows dev identity in local on a loopback host', async () => {
  const local = { ...config, ENVIRONMENT: 'local' }
  expect(await identityEmail(local, 'localhost')).toBe(config.DEV_IDENTITY_EMAIL)
  expect(await identityEmail(local, '127.0.0.1')).toBe(config.DEV_IDENTITY_EMAIL)
  for (const ENVIRONMENT of ['production', 'LOCAL', '', undefined]) {
    await expect(identityEmail({ ...config, ENVIRONMENT }, 'localhost')).rejects.toMatchObject({
      status: 401,
    })
  }
  await expect(identityEmail(local, 'gym.example.workers.dev')).rejects.toMatchObject({
    status: 401,
  })
})

it('honours the X-Dev-Identity override only in local on a loopback host', async () => {
  const local = { ...config, ENVIRONMENT: 'local', DEV_IDENTITY_EMAIL: '' }
  expect(await identityEmail(local, 'localhost', undefined, ' Desk@Example.com ')).toBe(
    'desk@example.com',
  )
  expect(
    await identityEmail(
      { ...local, DEV_IDENTITY_EMAIL: 'dev@example.com' },
      '127.0.0.1',
      undefined,
      'x@example.com',
    ),
  ).toBe('x@example.com')
  for (const ENVIRONMENT of ['staging', 'production', 'LOCAL', '', undefined]) {
    await expect(
      identityEmail({ ...config, ENVIRONMENT }, 'localhost', undefined, 'owner@example.com'),
    ).rejects.toMatchObject({ status: 401 })
  }
  for (const hostname of ['gym.example.workers.dev', 'localhost.example.com', '192.168.1.10']) {
    await expect(
      identityEmail(local, hostname, undefined, 'owner@example.com'),
    ).rejects.toMatchObject({ status: 401 })
  }

  // Through the app: the header alone gets nobody in outside local, or on a deployed host.
  const header = { 'X-Dev-Identity': 'owner@example.com' }
  await refused(header)
  for (const ENVIRONMENT of ['staging', 'production', undefined]) {
    await refused(header, { ...config, ENVIRONMENT })
  }
  // A deploy that kept ENVIRONMENT=local (a Host header can't fake the request URL's host).
  await refused(header, local, 'https://gym.example.workers.dev/api/me')
  await refused({ ...header, Host: 'localhost' }, local, 'https://gym.example.workers.dev/api/me')
  await env.DB.prepare(
    "INSERT OR IGNORE INTO staff (name, email, kind) VALUES ('Owner', 'owner@example.com', 'owner')",
  ).run()
  const ok = await app.request('/api/me', { headers: header }, { ...env, ...local })
  expect(ok.status).toBe(200)
  expect(await ok.json()).toMatchObject({ email: 'owner@example.com', kind: 'owner' })
})

it('checks signature, issuer, audience, expiration and email against stubbed team keys', async () => {
  const pair = await generateKeyPair('RS256')
  const other = await generateKeyPair('RS256')
  const jwk = await exportJWK(pair.publicKey)
  const mock = vi.fn(async () => Response.json({ keys: [{ ...jwk, kid: 'test' }] }))
  vi.stubGlobal('fetch', mock)
  const claims = {
    iss: issuer,
    aud: config.ACCESS_AUD,
    exp: Math.floor(Date.now() / 1000) + 600,
    email: 'Staff@example.com',
  }
  const sign = (changes: Partial<typeof claims>, key = pair.privateKey) =>
    new SignJWT({ ...claims, ...changes })
      .setProtectedHeader({ alg: 'RS256', kid: 'test' })
      .sign(key)
  expect(await identityEmail(config, 'localhost', await sign({}))).toBe('staff@example.com')
  // Outside local a valid Access login is never replaced by the dev override.
  expect(await identityEmail(config, 'localhost', await sign({}), 'owner@example.com')).toBe(
    'staff@example.com',
  )
  expect(
    await identityEmail(config, 'gym.example.workers.dev', await sign({}), 'owner@example.com'),
  ).toBe('staff@example.com')
  expect(mock).toHaveBeenCalledWith(issuer + '/cdn-cgi/access/certs', expect.anything())
  for (const token of [
    await sign({}, other.privateKey),
    await sign({ aud: 'other' }),
    await sign({ iss: 'other' }),
    await sign({ exp: 1 }),
    await sign({ exp: undefined }),
    await sign({ email: undefined }),
  ]) {
    await refused({ 'Cf-Access-Jwt-Assertion': token })
  }
})
