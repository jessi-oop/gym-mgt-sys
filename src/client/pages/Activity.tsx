import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { AuditEntry, AuditPage } from '../../shared/audit'
import type { DeviceSummary } from '../../shared/devices'
import type { StaffSummary } from '../../shared/staff'
import { ErrorText, Field, QueryProblem, selectClass } from '@/components/page'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { api } from '@/lib/api'
import { manilaTime } from '@/lib/time'

// shortcut: the actions written so far; later plans add theirs here (or serve the list from the API once it grows).
const actions = [
  'staff.create',
  'staff.update',
  'staff.deactivate',
  'staff.reactivate',
  'staff.pin_set',
  'staff.pin_unlock',
  'staff.pin_failed',
  'staff.pin_locked',
  'staff.pin_failures_cleared',
  'device.create',
  'device.revoke',
]

type Filters = { actor: string; action: string; from: string; to: string }
const noFilters: Filters = { actor: '', action: '', from: '', to: '' }

export function ActivityPage() {
  const [filters, setFilters] = useState(noFilters)
  const [page, setPage] = useState(1)
  const setFilter = (change: Partial<Filters>) => {
    setFilters({ ...filters, ...change })
    setPage(1)
  }

  const params = new URLSearchParams({ page: String(page) })
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value)
  const log = useQuery({
    queryKey: ['audit', params.toString()],
    queryFn: () => api.get<AuditPage>('/api/audit?' + params),
    placeholderData: keepPreviousData,
  })
  // Names for the IDs in the log; both lists are owner-only like the log itself.
  const staff = useQuery({
    queryKey: ['staff'],
    queryFn: () => api.get<StaffSummary[]>('/api/staff'),
  })
  const devices = useQuery({
    queryKey: ['devices'],
    queryFn: () => api.get<DeviceSummary[]>('/api/devices'),
  })

  if (log.isError && !log.data) return <QueryProblem error={log.error} />

  const staffName = (id: number | null) =>
    staff.data?.find((s) => s.id === id)?.name ?? `Staff #${id}`
  const deviceName = (id: number | null) =>
    devices.data?.find((d) => d.id === id)?.name ?? `Device #${id}`
  const actorName = (entry: AuditEntry) =>
    entry.actorType === 'staff'
      ? staffName(entry.actorId)
      : entry.actorType === 'device'
        ? deviceName(entry.actorId)
        : 'System'
  const entityName = (entry: AuditEntry) =>
    entry.entityType === 'staff'
      ? `Staff: ${staffName(Number(entry.entityId))}`
      : entry.entityType === 'device'
        ? `Device: ${deviceName(Number(entry.entityId))}`
        : `${entry.entityType} ${entry.entityId ?? ''}`

  return (
    <section className="space-y-6">
      <h1 className="text-3xl font-bold">Activity log</h1>

      <div className="grid max-w-4xl gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="grid gap-2">
          <Label htmlFor="filter-person">Person</Label>
          <select
            id="filter-person"
            className={selectClass}
            value={filters.actor}
            onChange={(e) => setFilter({ actor: e.target.value })}
          >
            <option value="">Everyone</option>
            {staff.data?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="filter-action">Action</Label>
          <select
            id="filter-action"
            className={selectClass}
            value={filters.action}
            onChange={(e) => setFilter({ action: e.target.value })}
          >
            <option value="">All actions</option>
            {actions.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </div>
        <Field
          id="filter-from"
          label="From"
          type="date"
          value={filters.from}
          onChange={(e) => setFilter({ from: e.target.value })}
        />
        <Field
          id="filter-to"
          label="To"
          type="date"
          value={filters.to}
          onChange={(e) => setFilter({ to: e.target.value })}
        />
      </div>
      {log.isError && <ErrorText>{log.error.message}</ErrorText>}

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-left text-sm">
          <thead className="bg-card text-muted-foreground">
            <tr>
              <th className="p-3">Time (Manila)</th>
              <th className="p-3">Person</th>
              <th className="p-3">Action</th>
              <th className="p-3">Entity</th>
            </tr>
          </thead>
          <tbody>
            {log.isPending && (
              <tr>
                <td colSpan={4} className="p-3">
                  Loading…
                </td>
              </tr>
            )}
            {log.data?.items.length === 0 && (
              <tr>
                <td colSpan={4} className="p-3 text-muted-foreground">
                  Nothing matches these filters.
                </td>
              </tr>
            )}
            {log.data?.items.map((entry) => (
              <tr key={entry.id} className="border-t border-border">
                <td className="p-3 whitespace-nowrap">{manilaTime(entry.createdAt)}</td>
                <td className="p-3">
                  <span className="font-semibold">{actorName(entry)}</span>
                  {entry.viaId !== null && (
                    <span className="text-muted-foreground"> via {staffName(entry.viaId)}</span>
                  )}
                </td>
                <td className="p-3">
                  <code>{entry.action}</code>
                </td>
                <td className="p-3">{entityName(entry)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center gap-3">
        <Button variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>
          Previous
        </Button>
        <span className="text-sm text-muted-foreground">Page {page}</span>
        <Button
          variant="outline"
          disabled={!log.data?.hasMore || log.isPlaceholderData}
          onClick={() => setPage(page + 1)}
        >
          Next
        </Button>
      </div>
    </section>
  )
}
