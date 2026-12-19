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

async function refused(headers: Record<string, string>) {
  const res = await app.request(
    '/api/me',
    { headers },
    { ...env, ...config },
    createExecutionContext(),
  )
  expect(res.status).toBe(401)
  expect(await res.json()).toMatchObject({ error: { code: 'unauthenticated' } })
}

it('ignores an unverified email and requires an assertion', async () => {
  await refused({})
  await refused({ 'Cf-Access-Authenticated-User-Email': 'owner@example.com' })
})

it('only allows dev identity in local', async () => {
  expect(await identityEmail({ ...config, ENVIRONMENT: 'local' })).toBe(config.DEV_IDENTITY_EMAIL)
  for (const ENVIRONMENT of ['production', 'LOCAL', '', undefined]) {
    await expect(identityEmail({ ...config, ENVIRONMENT })).rejects.toMatchObject({ status: 401 })
  }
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
  expect(await identityEmail(config, await sign({}))).toBe('staff@example.com')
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
