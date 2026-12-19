import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  Dumbbell,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldAlert,
  Tablet,
  Users,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { NavLink, Outlet } from 'react-router'
import type { Me } from '../../shared/staff'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { api, ApiError, meKey } from '@/lib/api'

const nav = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, ownerOnly: false },
  { to: '/staff', label: 'Staff', icon: Users, ownerOnly: true },
  { to: '/devices', label: 'Devices', icon: Tablet, ownerOnly: true },
  { to: '/activity', label: 'Activity log', icon: Activity, ownerOnly: true },
]

const kindLabel: Record<Me['kind'], string> = {
  owner: 'Owner',
  staff: 'Staff',
  front_desk: 'Front desk',
}

export function Shell() {
  const me = useQuery({ queryKey: meKey, queryFn: () => api.get<Me>('/api/me') })
  const [menuOpen, setMenuOpen] = useState(false)

  if (me.isPending) return <FullScreen>Loading…</FullScreen>
  if (me.isError) return <AuthProblem error={me.error} />

  const links = <NavLinks kind={me.data.kind} onNavigate={() => setMenuOpen(false)} />
  const user = (
    <div className="space-y-2 border-t border-border p-4">
      <p className="font-semibold">{me.data.name}</p>
      <p className="text-sm text-muted-foreground">{kindLabel[me.data.kind]}</p>
      <a
        href="/cdn-cgi/access/logout"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <LogOut className="size-4" aria-hidden /> Log out
      </a>
    </div>
  )

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_1fr]">
      <aside className="hidden border-r border-border bg-sidebar md:flex md:flex-col">
        <Brand />
        {links}
        {user}
      </aside>

      <header className="flex items-center justify-between border-b border-border bg-sidebar px-4 py-2 md:hidden">
        <Brand />
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Open menu">
              <Menu />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="bg-sidebar">
            <SheetTitle className="sr-only">Menu</SheetTitle>
            <Brand />
            {links}
            {user}
          </SheetContent>
        </Sheet>
      </header>

      <main className="p-4 md:p-8">
        <Outlet />
      </main>
    </div>
  )
}

function Brand() {
  return (
    <p className="flex items-center gap-2 p-4 font-heading text-xl font-bold uppercase">
      <Dumbbell className="size-5 text-red-text" aria-hidden /> Gym Management
    </p>
  )
}

function NavLinks({ kind, onNavigate }: { kind: Me['kind']; onNavigate: () => void }) {
  return (
    <nav aria-label="Main" className="flex flex-1 flex-col gap-1 p-2">
      {nav
        .filter((item) => !item.ownerOnly || kind === 'owner')
        .map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-md border-l-4 px-3 py-2 ${
                isActive
                  ? 'border-primary bg-sidebar-accent font-semibold'
                  : 'border-transparent text-muted-foreground hover:bg-sidebar-accent hover:text-foreground'
              }`
            }
          >
            <Icon className="size-4" aria-hidden /> {label}
          </NavLink>
        ))}
    </nav>
  )
}

function FullScreen({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center p-4 text-center" aria-live="polite">
      <div className="max-w-md space-y-3">{children}</div>
    </main>
  )
}

function AuthProblem({ error }: { error: Error }) {
  const code = error instanceof ApiError ? error.code : null
  const [title, text] =
    code === 'not_staff'
      ? ['Not authorised', 'This email is not on the staff list. Ask the owner to add you.']
      : error instanceof ApiError && error.status === 401
        ? [
            'Not signed in',
            'Your sign-in is missing or has expired. Reload the page to sign in again.',
          ]
        : ['Something went wrong', error.message]
  return (
    <FullScreen>
      <ShieldAlert className="mx-auto size-10 text-red-text" aria-hidden />
      <h1 className="text-3xl font-bold">{title}</h1>
      <p className="text-muted-foreground">{text}</p>
      {code !== 'not_staff' && <Button onClick={() => window.location.reload()}>Reload</Button>}
      <p>
        <a href="/cdn-cgi/access/logout" className="text-sm underline">
          Sign in with a different email
        </a>
      </p>
    </FullScreen>
  )
}
