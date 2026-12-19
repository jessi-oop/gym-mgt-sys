import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ban, CircleCheck, Copy, TriangleAlert } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { CreatedDevice, DeviceSummary } from '../../shared/devices'
import { ConfirmButton, ErrorText, Field, QueryProblem } from '@/components/page'
import { Button } from '@/components/ui/button'
import { api, ApiError } from '@/lib/api'
import { manilaTime } from '@/lib/time'

const devicesKey = ['devices'] as const

export function DevicesPage() {
  const queryClient = useQueryClient()
  const list = useQuery({
    queryKey: devicesKey,
    queryFn: () => api.get<DeviceSummary[]>('/api/devices'),
  })
  const [name, setName] = useState('')
  const create = useMutation({
    mutationFn: () => api.send<CreatedDevice>('POST', '/api/devices', { name }),
    onSuccess: async () => {
      setName('')
      await queryClient.invalidateQueries({ queryKey: devicesKey })
    },
  })
  const revoke = (id: number) =>
    api
      .send('POST', `/api/devices/${id}/revoke`, {})
      .then(() => queryClient.invalidateQueries({ queryKey: devicesKey }))

  if (list.isPending) return <p>Loading…</p>
  if (list.isError) return <QueryProblem error={list.error} />

  function submit(event: FormEvent) {
    event.preventDefault()
    create.mutate()
  }
  const nameError = create.error instanceof ApiError ? create.error.fields?.name : undefined

  return (
    <section className="space-y-6">
      <h1 className="text-3xl font-bold">Devices</h1>
      <p className="max-w-prose text-muted-foreground">
        A device (the front-desk tablet) can only check members in. Pair it by opening{' '}
        <code>/station</code> on it and entering the token shown here when you add it.
      </p>

      <form onSubmit={submit} className="flex max-w-md items-end gap-2" noValidate>
        <div className="flex-1">
          <Field
            id="device-name"
            label="New device name"
            placeholder="Front-desk tablet"
            value={name}
            error={nameError}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <Button type="submit" disabled={create.isPending}>
          Add device
        </Button>
      </form>
      {create.error && !nameError && <ErrorText>{create.error.message}</ErrorText>}
      {create.data && <TokenOnce device={create.data} onDone={() => create.reset()} />}

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-left text-sm">
          <thead className="bg-card text-muted-foreground">
            <tr>
              <th className="p-3">Name</th>
              <th className="p-3">Status</th>
              <th className="p-3">Last seen (Manila)</th>
              <th className="p-3">Added</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {list.data.length === 0 && (
              <tr>
                <td colSpan={5} className="p-3 text-muted-foreground">
                  No devices yet.
                </td>
              </tr>
            )}
            {list.data.map((device) => (
              <tr key={device.id} className="border-t border-border">
                <td className="p-3 font-semibold">{device.name}</td>
                <td className="p-3">
                  {device.revoked ? (
                    <span className="flex items-center gap-1 text-muted-foreground">
                      <Ban className="size-4" aria-hidden /> Revoked
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-ok">
                      <CircleCheck className="size-4" aria-hidden /> Active
                    </span>
                  )}
                </td>
                <td className="p-3">
                  {device.lastSeenAt ? manilaTime(device.lastSeenAt) : 'Never'}
                </td>
                <td className="p-3">{manilaTime(device.createdAt)}</td>
                <td className="p-3">
                  {!device.revoked && (
                    <ConfirmButton
                      label="Revoke"
                      title={`Revoke ${device.name}?`}
                      text="Its token stops working at once. To use the device again, add it as a new device."
                      onConfirm={() => revoke(device.id)}
                    />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function TokenOnce({ device, onDone }: { device: CreatedDevice; onDone: () => void }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    await navigator.clipboard.writeText(device.token)
    setCopied(true)
  }
  return (
    <div className="max-w-2xl space-y-3 rounded-lg border border-warn bg-card p-4" role="status">
      <p className="flex items-center gap-2 font-semibold text-warn">
        <TriangleAlert className="size-5" aria-hidden /> Copy this token now. You won't see it
        again.
      </p>
      <p className="text-sm">
        Token for <strong>{device.name}</strong>: enter it on the device at <code>/station</code>.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <code data-testid="device-token" className="rounded bg-muted px-2 py-1 break-all">
          {device.token}
        </code>
        <Button size="sm" variant="outline" onClick={copy}>
          <Copy aria-hidden /> {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
      <Button size="sm" onClick={onDone}>
        Done
      </Button>
    </div>
  )
}
