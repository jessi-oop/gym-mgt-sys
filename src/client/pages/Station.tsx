import { useQuery } from '@tanstack/react-query'
import { Ban, CircleCheck, Tablet } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { ErrorText, Field } from '@/components/page'
import { Button } from '@/components/ui/button'
import { ApiError, parseError } from '@/lib/api'

const tokenKey = 'stationToken'

/** The tablet's page: no Access login, no /api/me. It pairs once with a device token. */
export function StationPage() {
  const [token, setToken] = useState(() => localStorage.getItem(tokenKey))
  const [entering, setEntering] = useState(token === null)
  const ping = useQuery({
    queryKey: ['station', token],
    enabled: token !== null && !entering,
    retry: false,
    queryFn: async () => {
      const res = await fetch('/api/station/ping', {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) throw await parseError(res)
      return (await res.json()) as { deviceName: string }
    },
  })

  function save(value: string) {
    localStorage.setItem(tokenKey, value)
    setToken(value)
    setEntering(false)
  }

  const refused = ping.error instanceof ApiError && ping.error.status === 401

  return (
    <main className="grid min-h-dvh place-items-center bg-background p-4 text-center">
      <div className="w-full max-w-lg space-y-4 rounded-xl border-4 border-primary p-8">
        <Tablet className="mx-auto size-10 text-red-text" aria-hidden />
        {entering ? (
          <TokenForm onSave={save} onCancel={token === null ? null : () => setEntering(false)} />
        ) : ping.isPending ? (
          <p>Checking pairing…</p>
        ) : ping.isSuccess ? (
          <h1 className="flex items-center justify-center gap-2 text-3xl font-bold text-ok">
            <CircleCheck className="size-7" aria-hidden /> Paired as {ping.data.deviceName}
          </h1>
        ) : refused ? (
          <>
            <h1 className="flex items-center justify-center gap-2 text-3xl font-bold">
              <Ban className="size-7 text-red-text" aria-hidden /> Revoked — ask the owner for a new
              token
            </h1>
            <p className="text-muted-foreground">This device's token is no longer accepted.</p>
          </>
        ) : (
          <>
            <h1 className="text-3xl font-bold">Not paired</h1>
            <ErrorText>Can't reach the server: {ping.error?.message}</ErrorText>
            <Button onClick={() => ping.refetch()}>Try again</Button>
          </>
        )}
        {!entering && (
          <Button variant="outline" onClick={() => setEntering(true)}>
            Enter a new token
          </Button>
        )}
      </div>
    </main>
  )
}

function TokenForm({
  onSave,
  onCancel,
}: {
  onSave: (token: string) => void
  onCancel: (() => void) | null
}) {
  const [value, setValue] = useState('')
  function submit(event: FormEvent) {
    event.preventDefault()
    if (value.trim()) onSave(value.trim())
  }
  return (
    <form onSubmit={submit} className="space-y-4 text-left">
      <h1 className="text-center text-3xl font-bold">Not paired</h1>
      <p className="text-center text-muted-foreground">
        Ask the owner to add this tablet under Devices, then enter the token once.
      </p>
      <Field
        id="station-token"
        label="Device token"
        autoComplete="off"
        required
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <div className="flex justify-center gap-2">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit">Pair this device</Button>
      </div>
    </form>
  )
}
