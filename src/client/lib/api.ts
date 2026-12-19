import { QueryClient } from '@tanstack/react-query'
import type { Me } from '../../shared/staff'

/** An API error in the server's `{error:{code,message,fields?}}` shape. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly fields?: Record<string, string>

  constructor(status: number, code: string, message: string, fields?: Record<string, string>) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fields = fields
  }
}

export async function parseError(res: Response): Promise<ApiError> {
  const body: unknown = await res.json().catch(() => null)
  const error = (body as { error?: unknown } | null)?.error as
    { code?: unknown; message?: unknown; fields?: unknown } | undefined
  if (typeof error?.code !== 'string') {
    return new ApiError(res.status, 'http_error', `Request failed (${res.status})`)
  }
  const message = typeof error.message === 'string' ? error.message : 'Request failed'
  const fields =
    error.fields && typeof error.fields === 'object'
      ? (error.fields as Record<string, string>)
      : undefined
  return new ApiError(res.status, error.code, message, fields)
}

export const pinErrorCodes = ['pin_required', 'pin_invalid', 'pin_locked']

export type PinAnswer = { actorId: number; pin: string }
/** Ask the person at the front desk who they are. `null` means they cancelled. */
export type PinPrompt = (error: ApiError) => Promise<PinAnswer | null>

type Options = {
  fetch?: typeof fetch
  loginKind: () => Me['kind'] | undefined
  askPin: PinPrompt
}

export function createApiClient({ fetch: fetchFn = fetch, loginKind, askPin }: Options) {
  async function call<T>(path: string, init: RequestInit): Promise<T> {
    const res = await fetchFn(path, init)
    if (!res.ok) throw await parseError(res)
    return (res.status === 204 ? undefined : await res.json()) as T
  }

  return {
    get: <T>(path: string) => call<T>(path, { headers: { Accept: 'application/json' } }),

    /** A write. On the front-desk login a PIN error asks for a person and PIN, then retries. */
    async send<T>(method: string, path: string, body?: unknown): Promise<T> {
      const headers: Record<string, string> = { Accept: 'application/json' }
      if (body !== undefined) headers['Content-Type'] = 'application/json'
      const init = { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }
      try {
        return await call<T>(path, init)
      } catch (first) {
        let error = first
        while (
          error instanceof ApiError &&
          pinErrorCodes.includes(error.code) &&
          loginKind() === 'front_desk'
        ) {
          const answer = await askPin(error)
          if (!answer) throw error
          try {
            // The PIN lives only in this request's headers; it is never kept.
            return await call<T>(path, {
              ...init,
              headers: {
                ...headers,
                'X-Actor-Id': String(answer.actorId),
                'X-Actor-Pin': answer.pin,
              },
            })
          } catch (next) {
            error = next
          }
        }
        throw error
      }
    },
  }
}

export const meKey = ['me'] as const

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // A 4xx will not fix itself; retry only network and server errors.
      retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
    },
  },
})

let pinPrompt: PinPrompt = async () => null
/** The mounted `PinDialog` registers itself here. */
export function setPinPrompt(prompt: PinPrompt) {
  pinPrompt = prompt
}

export const api = createApiClient({
  loginKind: () => queryClient.getQueryData<Me>(meKey)?.kind,
  askPin: (error) => pinPrompt(error),
})
