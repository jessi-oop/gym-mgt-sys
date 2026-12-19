import { z } from 'zod'

export const createDevice = z.strictObject({ name: z.string().trim().min(1) })
export const deviceParams = z.object({
  id: z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(z.int().positive()),
})
export const revokeDevice = z.strictObject({})

export type CreateDevice = z.infer<typeof createDevice>

/** A row of `GET /api/devices`; times are SQLite UTC (`YYYY-MM-DD HH:MM:SS`). */
export type DeviceSummary = {
  id: number
  name: string
  createdAt: string
  lastSeenAt: string | null
  revoked: boolean
}
/** `POST /api/devices`: the token is returned this once only. */
export type CreatedDevice = DeviceSummary & { token: string }
