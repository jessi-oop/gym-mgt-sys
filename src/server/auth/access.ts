import { createRemoteJWKSet, jwtVerify } from 'jose'
import { AppError } from '../errors'

export type AccessConfig = {
  ENVIRONMENT?: string
  DEV_IDENTITY_EMAIL?: string
  ACCESS_TEAM_DOMAIN?: string
  ACCESS_AUD?: string
}

let cached: { issuer: string; keys: ReturnType<typeof createRemoteJWKSet> } | undefined

function teamKeys(issuer: string) {
  if (cached?.issuer !== issuer) {
    cached = { issuer, keys: createRemoteJWKSet(new URL('/cdn-cgi/access/certs', issuer)) }
  }
  return cached.keys
}

const loopbackHosts = ['localhost', '127.0.0.1']

/**
 * The signed-in email. Only when `ENVIRONMENT=local` and the request URL's `hostname` is loopback:
 * `devOverride` (the `X-Dev-Identity` header, used by E2E to switch people) wins over
 * `DEV_IDENTITY_EMAIL`. Anywhere else both are ignored, so a deploy that somehow kept
 * `ENVIRONMENT=local` still needs a real Access login.
 */
export async function identityEmail(
  env: AccessConfig,
  hostname: string,
  assertion?: string,
  devOverride?: string,
) {
  const dev = devOverride?.trim() || env.DEV_IDENTITY_EMAIL?.trim()
  if (env.ENVIRONMENT === 'local' && loopbackHosts.includes(hostname) && dev) {
    return dev.toLowerCase()
  }

  const denied = new AppError(401, 'unauthenticated', 'Authentication required')
  const domain = env.ACCESS_TEAM_DOMAIN
  const audience = env.ACCESS_AUD
  if (!assertion || !domain || !audience) throw denied
  try {
    const issuer = new URL(domain.includes('://') ? domain : 'https://' + domain).origin
    if (!issuer.startsWith('https://')) throw denied
    const { payload } = await jwtVerify(assertion, teamKeys(issuer), {
      issuer,
      audience,
      algorithms: ['RS256'],
      requiredClaims: ['exp'],
    })
    if (typeof payload.email !== 'string' || !payload.email.trim()) throw denied
    return payload.email.trim().toLowerCase()
  } catch {
    throw denied
  }
}
