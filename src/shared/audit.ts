import { z } from 'zod'

const positiveInt = z.string().regex(/^\d+$/).transform(Number).pipe(z.int().positive())

export const auditQuery = z
  .object({
    actor: positiveInt.optional(),
    action: z.string().trim().min(1).optional(),
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    page: positiveInt.pipe(z.int32()).default(1),
    pageSize: positiveInt.pipe(z.number().max(100)).default(25),
  })
  .refine(({ from, to }) => !from || !to || from <= to, {
    path: ['to'],
    message: 'End date must be on or after start date',
  })

export type AuditQuery = z.infer<typeof auditQuery>

export type AuditEntry = {
  id: number
  actorType: 'staff' | 'device' | 'system'
  actorId: number | null
  viaId: number | null
  action: string
  entityType: string
  entityId: string | null
  beforeJson: unknown
  afterJson: unknown
  createdAt: string
}
/** `GET /api/audit` */
export type AuditPage = { items: AuditEntry[]; page: number; pageSize: number; hasMore: boolean }
