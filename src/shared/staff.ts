import { z } from 'zod'

export const staffParams = z.object({
  id: z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(z.int().positive()),
})

export const createStaff = z.strictObject({
  name: z.string().trim().min(1),
  email: z.string().trim().toLowerCase().pipe(z.email()),
  kind: z.enum(['owner', 'staff', 'front_desk']),
})
export const editStaff = createStaff.partial().refine((data) => Object.keys(data).length > 0, {
  message: 'Provide at least one staff field',
})
export const setStaffPin = z.strictObject({ pin: z.string().regex(/^\d{4}$/) })
export const staffAction = z.strictObject({})

export type CreateStaff = z.infer<typeof createStaff>
export type EditStaff = z.infer<typeof editStaff>

export type StaffKind = CreateStaff['kind']
/** `GET /api/me` */
export type Me = { id: number; name: string; email: string; kind: StaffKind }
/** A row of `GET /api/staff` */
export type StaffSummary = Me & { active: boolean; hasPin: boolean; pinLocked: boolean }
/** A row of `GET /api/staff/actors`: who can sign a front-desk write */
export type Actor = { id: number; name: string }
