import type { ErrorHandler, NotFoundHandler } from 'hono'
import { HTTPException } from 'hono/http-exception'
import type { ContentfulStatusCode } from 'hono/utils/http-status'

export type ErrorBody = {
  error: { code: string; message: string; fields?: Record<string, string> }
}

/** An error the client should see: status, a stable code, a message, and field errors for `invalid`. */
export class AppError extends HTTPException {
  readonly code: string
  readonly fields?: Record<string, string>

  constructor(
    status: ContentfulStatusCode,
    code: string,
    message: string,
    fields?: Record<string, string>,
  ) {
    super(status, { message })
    this.code = code
    this.fields = fields
  }
}

export const onError: ErrorHandler = (err, c) => {
  if (err instanceof AppError) {
    const body: ErrorBody = { error: { code: err.code, message: err.message } }
    if (err.fields) body.error.fields = err.fields
    return c.json(body, err.status)
  }
  // Hono's own exceptions (e.g. malformed JSON body) keep their status.
  if (err instanceof HTTPException) {
    const code = err.status === 400 ? 'bad_request' : 'http_error'
    return c.json<ErrorBody>(
      { error: { code, message: err.message || 'Request failed' } },
      err.status,
    )
  }
  console.error(err)
  return c.json<ErrorBody>({ error: { code: 'internal', message: 'Internal server error' } }, 500)
}

export const notFound: NotFoundHandler = (c) =>
  c.json<ErrorBody>({ error: { code: 'not_found', message: 'Not found' } }, 404)
