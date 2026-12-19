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
