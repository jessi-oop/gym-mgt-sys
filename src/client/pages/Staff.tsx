import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleCheck, CircleX, KeyRound, Lock, LockOpen, Minus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { CreateStaff, StaffSummary } from '../../shared/staff'
import { ConfirmButton, ErrorText, Field, QueryProblem, selectClass } from '@/components/page'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { api, ApiError } from '@/lib/api'

const staffKey = ['staff'] as const
const kindLabel = { owner: 'Owner', staff: 'Staff', front_desk: 'Front desk' }

// 409 codes the staff API can answer with, in words for the form.
const conflictText: Record<string, string> = {
  email_taken: 'This email is already used by another account.',
  self_email_change: 'You cannot change your own email.',
  self_kind_change: 'You cannot change your own account kind.',
  self_deactivation: 'You cannot deactivate your own account.',
}

const fieldOfConflict: Record<string, string> = {
  email_taken: 'email',
  self_email_change: 'email',
  self_kind_change: 'kind',
}

function errorText(error: unknown) {
  if (error instanceof ApiError) return conflictText[error.code] ?? error.message
  return error instanceof Error ? error.message : String(error)
}

export function StaffPage() {
  const list = useQuery({
    queryKey: staffKey,
    queryFn: () => api.get<StaffSummary[]>('/api/staff'),
  })
  const [editing, setEditing] = useState<StaffSummary | 'new' | null>(null)
  const [pinFor, setPinFor] = useState<StaffSummary | null>(null)

  if (list.isPending) return <p>Loading…</p>
  if (list.isError) return <QueryProblem error={list.error} />

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">Staff</h1>
        <Button onClick={() => setEditing('new')}>Add staff</Button>
      </div>

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-left text-sm">
          <thead className="bg-card text-muted-foreground">
            <tr>
              <th className="p-3">Name</th>
              <th className="p-3">Email</th>
              <th className="p-3">Kind</th>
              <th className="p-3">Status</th>
              <th className="p-3">PIN</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {list.data.map((person) => (
              <StaffRow
                key={person.id}
                person={person}
                onEdit={() => setEditing(person)}
                onPin={() => setPinFor(person)}
              />
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <StaffForm person={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      )}
      {pinFor && <PinForm person={pinFor} onClose={() => setPinFor(null)} />}
    </section>
  )
}

function StaffRow({
  person,
  onEdit,
  onPin,
}: {
  person: StaffSummary
  onEdit: () => void
  onPin: () => void
}) {
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const act = async (path: string) => {
    setError(null)
    try {
      await api.send('POST', `/api/staff/${person.id}/${path}`, {})
      await queryClient.invalidateQueries({ queryKey: staffKey })
    } catch (e) {
      setError(errorText(e))
      throw e
    }
  }
  const canPin = person.kind !== 'front_desk'

  return (
    <tr className="border-t border-border align-top">
      <td className="p-3 font-semibold">{person.name}</td>
      <td className="p-3">{person.email}</td>
      <td className="p-3">{kindLabel[person.kind]}</td>
      <td className="p-3">
        {person.active ? (
          <span className="flex items-center gap-1 text-ok">
            <CircleCheck className="size-4" aria-hidden /> Active
          </span>
        ) : (
          <span className="flex items-center gap-1 text-muted-foreground">
            <CircleX className="size-4" aria-hidden /> Inactive
          </span>
        )}
      </td>
      <td className="p-3">
        {!canPin ? (
          <span className="flex items-center gap-1 text-muted-foreground">
            <Minus className="size-4" aria-hidden /> Not used
          </span>
        ) : person.pinLocked ? (
          <span className="flex items-center gap-1 text-warn">
            <Lock className="size-4" aria-hidden /> Locked
          </span>
        ) : person.hasPin ? (
          <span className="flex items-center gap-1">
            <KeyRound className="size-4" aria-hidden /> PIN set
          </span>
        ) : (
          <span className="flex items-center gap-1 text-muted-foreground">
            <CircleX className="size-4" aria-hidden /> No PIN
          </span>
        )}
      </td>
      <td className="p-3">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={onEdit}>
            Edit
          </Button>
          {canPin && (
            <Button size="sm" variant="outline" onClick={onPin}>
              {person.hasPin ? 'Reset PIN' : 'Set PIN'}
            </Button>
          )}
          {person.pinLocked && (
            <Button size="sm" variant="outline" onClick={() => act('pin/unlock').catch(() => {})}>
              <LockOpen aria-hidden /> Unlock
            </Button>
          )}
          {person.active ? (
            <ConfirmButton
              label="Deactivate"
              title={`Deactivate ${person.name}?`}
              text="They can no longer sign in or sign front-desk changes. You can reactivate them later."
              onConfirm={() => act('deactivate')}
            />
          ) : (
            <Button size="sm" variant="outline" onClick={() => act('reactivate').catch(() => {})}>
              Reactivate
            </Button>
          )}
        </div>
        {error && <ErrorText>{error}</ErrorText>}
      </td>
    </tr>
  )
}

function StaffForm({ person, onClose }: { person: StaffSummary | null; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState<CreateStaff>(
    person
      ? { name: person.name, email: person.email, kind: person.kind }
      : { name: '', email: '', kind: 'staff' },
  )
  const save = useMutation({
    mutationFn: () =>
      person
        ? api.send('PATCH', `/api/staff/${person.id}`, form)
        : api.send('POST', '/api/staff', form),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: staffKey })
      onClose()
    },
  })
  const error = save.error instanceof ApiError ? save.error : null
  const conflictField = error && fieldOfConflict[error.code]
  const fields: Record<string, string> = conflictField
    ? { [conflictField]: errorText(error) }
    : (error?.fields ?? {})
  const formError = save.error && !conflictField && !error?.fields

  function submit(event: FormEvent) {
    event.preventDefault()
    save.mutate()
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4" noValidate>
          <DialogHeader>
            <DialogTitle>{person ? `Edit ${person.name}` : 'Add staff'}</DialogTitle>
            <DialogDescription>Their email must match the one they sign in with.</DialogDescription>
          </DialogHeader>
          {formError && <ErrorText>{errorText(save.error)}</ErrorText>}
          <Field
            id="staff-name"
            label="Name"
            value={form.name}
            error={fields.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <Field
            id="staff-email"
            label="Email"
            type="email"
            value={form.email}
            error={fields.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
          <div className="grid gap-2">
            <Label htmlFor="staff-kind">Kind</Label>
            <select
              id="staff-kind"
              className={selectClass}
              value={form.kind}
              onChange={(e) => setForm({ ...form, kind: e.target.value as CreateStaff['kind'] })}
            >
              <option value="staff">Staff</option>
              <option value="owner">Owner</option>
              <option value="front_desk">Front desk (shared PC)</option>
            </select>
            {fields.kind && <p className="text-sm text-destructive">{fields.kind}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function PinForm({ person, onClose }: { person: StaffSummary; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [pin, setPin] = useState('')
  const save = useMutation({
    mutationFn: () => api.send('PUT', `/api/staff/${person.id}/pin`, { pin }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: staffKey })
      onClose()
    },
  })
  const fieldError =
    save.error instanceof ApiError && save.error.fields ? 'Enter exactly 4 digits.' : undefined

  function submit(event: FormEvent) {
    event.preventDefault()
    save.mutate()
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>
              {person.hasPin ? 'Reset' : 'Set'} PIN for {person.name}
            </DialogTitle>
            <DialogDescription>
              4 digits. They type it at the front desk to sign their changes. Setting it also
              unlocks it.
            </DialogDescription>
          </DialogHeader>
          {save.error && !fieldError && <ErrorText>{errorText(save.error)}</ErrorText>}
          <Field
            id="new-pin"
            label="New PIN"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            pattern="[0-9]{4}"
            maxLength={4}
            required
            value={pin}
            error={fieldError}
            onChange={(e) => setPin(e.target.value)}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              Save PIN
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
