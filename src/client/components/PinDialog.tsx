import { useQuery } from '@tanstack/react-query'
import { CircleAlert } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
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
import type { Actor } from '../../shared/staff'
import { selectClass } from '@/components/page'
import { api, setPinPrompt, type ApiError, type PinAnswer } from '@/lib/api'

type Pending = { error: ApiError; resolve: (answer: PinAnswer | null) => void }

/** Asks who is at the front desk before a write. Mounted once; the API client opens it. */
export function PinDialog() {
  const [pending, setPending] = useState<Pending | null>(null)
  const [actorId, setActorId] = useState('')
  const [pin, setPin] = useState('')
  const pendingRef = useRef<Pending | null>(null)
  const actors = useQuery({
    queryKey: ['actors'],
    queryFn: () => api.get<Actor[]>('/api/staff/actors'),
    enabled: pending !== null,
  })

  useEffect(() => {
    setPinPrompt(
      (error) =>
        new Promise((resolve) => {
          pendingRef.current?.resolve(null)
          pendingRef.current = { error, resolve }
          setPending(pendingRef.current)
        }),
    )
    return () => setPinPrompt(async () => null)
  }, [])

  function finish(answer: PinAnswer | null) {
    pendingRef.current?.resolve(answer)
    pendingRef.current = null
    setPending(null)
    setPin('') // The PIN never outlives the request it was typed for.
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    finish({ actorId: Number(actorId), pin })
  }

  const message = pending && pending.error.code !== 'pin_required' ? pending.error.message : null

  return (
    <Dialog open={pending !== null} onOpenChange={(open) => !open && finish(null)}>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Who is making this change?</DialogTitle>
            <DialogDescription>
              Pick your name and enter your 4-digit PIN. It is used for this change only.
            </DialogDescription>
          </DialogHeader>
          {message && (
            <p role="alert" className="flex items-center gap-2 text-sm text-destructive">
              <CircleAlert className="size-4" aria-hidden /> {message}
            </p>
          )}
          <div className="grid gap-2">
            <Label htmlFor="pin-actor">Your name</Label>
            <select
              id="pin-actor"
              className={selectClass}
              required
              autoFocus
              value={actorId}
              onChange={(e) => setActorId(e.target.value)}
            >
              <option value="">{actors.isPending ? 'Loading…' : 'Choose your name'}</option>
              {actors.data?.map((actor) => (
                <option key={actor.id} value={actor.id}>
                  {actor.name}
                </option>
              ))}
            </select>
            {actors.isError && <p className="text-sm text-destructive">{actors.error.message}</p>}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="pin-code">PIN</Label>
            <Input
              id="pin-code"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              pattern="[0-9]{4}"
              maxLength={4}
              required
              value={pin}
              onChange={(e) => setPin(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => finish(null)}>
              Cancel
            </Button>
            <Button type="submit">Confirm</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
