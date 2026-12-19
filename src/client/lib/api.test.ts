import { describe, expect, it, vi } from 'vitest'
import { ApiError, createApiClient, parseError, type PinPrompt } from './api'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const fail = (status: number, code: string, message = code) =>
  json(status, { error: { code, message } })

function setup(responses: Response[], kind: 'owner' | 'staff' | 'front_desk', answers: PinPrompt) {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => responses.shift() ?? json(500, {}))
  const askPin = vi.fn(answers)
  const client = createApiClient({ fetch, loginKind: () => kind, askPin })
  return { client, fetch, askPin }
}
const headersOf = (fetch: ReturnType<typeof vi.fn>, call: number) =>
  (fetch.mock.calls[call][1] as RequestInit).headers as Record<string, string>

describe('parseError', () => {
  it('reads code, message and fields', async () => {
    const err = await parseError(
      json(400, {
        error: { code: 'invalid', message: 'Invalid request', fields: { name: 'Required' } },
      }),
    )
    expect(err).toBeInstanceOf(ApiError)
    expect(err).toMatchObject({ status: 400, code: 'invalid', message: 'Invalid request' })
    expect(err.fields).toEqual({ name: 'Required' })
  })

  it('falls back for a body that is not the error shape', async () => {
    const err = await parseError(new Response('<html>Bad gateway</html>', { status: 502 }))
    expect(err).toMatchObject({ status: 502, code: 'http_error', fields: undefined })
  })
})

describe('get', () => {
  it('returns JSON and throws ApiError on failure', async () => {
    const { client } = setup(
      [json(200, { ok: true }), fail(403, 'not_staff')],
      'owner',
      async () => null,
    )
    await expect(client.get('/api/health')).resolves.toEqual({ ok: true })
    await expect(client.get('/api/me')).rejects.toMatchObject({ status: 403, code: 'not_staff' })
  })
})

describe('send with PIN retry', () => {
  it('front desk: asks for a PIN on pin_required and retries with actor headers', async () => {
    const { client, fetch, askPin } = setup(
      [fail(401, 'pin_required'), json(200, { id: 9 })],
      'front_desk',
      async () => ({ actorId: 2, pin: '1234' }),
    )
    await expect(client.send('POST', '/api/staff', { name: 'A' })).resolves.toEqual({ id: 9 })
    expect(askPin).toHaveBeenCalledOnce()
    expect(headersOf(fetch, 0)['X-Actor-Pin']).toBeUndefined()
    expect(headersOf(fetch, 1)).toMatchObject({ 'X-Actor-Id': '2', 'X-Actor-Pin': '1234' })
    expect(fetch.mock.calls[1][1]?.body).toBe(JSON.stringify({ name: 'A' }))
  })

  it('front desk: asks again with the error after pin_invalid, then succeeds', async () => {
    const pins = ['0000', '1234']
    const { client, askPin } = setup(
      [
        fail(401, 'pin_required'),
        fail(401, 'pin_invalid', 'Invalid staff ID or PIN'),
        json(200, {}),
      ],
      'front_desk',
      async () => ({ actorId: 2, pin: pins.shift() ?? '' }),
    )
    await client.send('PATCH', '/api/staff/2', { name: 'B' })
    expect(askPin).toHaveBeenCalledTimes(2)
    expect(askPin.mock.calls[1][0]).toMatchObject({
      code: 'pin_invalid',
      message: 'Invalid staff ID or PIN',
    })
  })

  it('front desk: cancelling after pin_locked throws the locked error', async () => {
    let calls = 0
    const { client } = setup(
      [fail(401, 'pin_required'), fail(423, 'pin_locked', 'PIN locked')],
      'front_desk',
      async () => (calls++ === 0 ? { actorId: 2, pin: '1111' } : null),
    )
    await expect(client.send('POST', '/api/x')).rejects.toMatchObject({
      status: 423,
      code: 'pin_locked',
    })
  })

  it('front desk: a non-PIN error after the retry is thrown without asking again', async () => {
    const { client, askPin } = setup(
      [fail(401, 'pin_required'), fail(409, 'email_taken')],
      'front_desk',
      async () => ({ actorId: 2, pin: '1234' }),
    )
    await expect(client.send('POST', '/api/staff')).rejects.toMatchObject({ code: 'email_taken' })
    expect(askPin).toHaveBeenCalledOnce()
  })

  it.each(['owner', 'staff'] as const)('%s login never sees the PIN prompt', async (kind) => {
    const { client, askPin } = setup([fail(401, 'pin_required')], kind, async () => ({
      actorId: 1,
      pin: '1234',
    }))
    await expect(client.send('POST', '/api/x')).rejects.toMatchObject({ code: 'pin_required' })
    expect(askPin).not.toHaveBeenCalled()
  })
})
