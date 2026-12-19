import { CircleAlert, ShieldAlert } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ApiError } from '@/lib/api'

/** What a page shows when its query failed; staff and front desk on an owner page see "Owner only". */
export function QueryProblem({ error }: { error: Error }) {
  if (error instanceof ApiError && error.code === 'not_owner') {
    return (
      <section className="max-w-md space-y-2">
        <h1 className="flex items-center gap-2 text-3xl font-bold">
          <ShieldAlert className="size-7 text-red-text" aria-hidden /> Owner only
        </h1>
        <p className="text-muted-foreground">Only the owner can open this page.</p>
      </section>
    )
  }
  return <ErrorText>{error.message}</ErrorText>
}

export function ErrorText({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="flex items-center gap-2 text-sm text-destructive">
      <CircleAlert className="size-4 shrink-0" aria-hidden /> {children}
    </p>
  )
}

/** Label, input and its field error from a `400 invalid` response. */
export function Field({
  id,
  label,
  error,
  ...input
}: { id: string; label: string; error?: string } & React.ComponentProps<'input'>) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? id + '-error' : undefined}
        {...input}
      />
      {error && (
        <p id={id + '-error'} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

export const selectClass =
  'h-8 w-full rounded-lg border border-input bg-input/30 px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50'

/** A red-outline action that asks before it runs (design: destructive actions confirm). */
export function ConfirmButton({
  label,
  title,
  text,
  onConfirm,
}: {
  label: string
  title: string
  text: string
  onConfirm: () => Promise<unknown>
}) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function confirm() {
    setBusy(true)
    setError(null)
    try {
      await onConfirm()
      setOpen(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        className="border-destructive text-destructive"
        onClick={() => setOpen(true)}
      >
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{text}</DialogDescription>
          </DialogHeader>
          {error && <ErrorText>{error}</ErrorText>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="outline"
              className="border-destructive text-destructive"
              disabled={busy}
              onClick={confirm}
            >
              {label}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
