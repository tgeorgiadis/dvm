import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useAuth } from 'better-convex/react'
import { useCRPC } from '@/lib/convex/crpc'

export const Route = createFileRoute('/sessions')({
  component: SessionsPage,
})

function SessionsPage() {
  const crpc = useCRPC()
  const { isAuthenticated, isLoading: authLoading } = useAuth()
  const { data: sessions, isPending } = useQuery({
    ...crpc.measurements.listMySessions.queryOptions({}),
    enabled: isAuthenticated,
  })

  return (
    <div className="page-wrap px-4 pb-8 pt-6">
      <nav className="mb-4 text-sm">
        <Link to="/" className="text-[var(--lagoon-deep)] hover:underline">
          Home
        </Link>
        <span className="mx-2 text-[var(--sea-ink-soft)]">/</span>
        <Link to="/my-monitors" className="text-[var(--lagoon-deep)] hover:underline">
          My Monitors
        </Link>
      </nav>
      <h1 className="text-2xl font-bold text-[var(--sea-ink)]">Sessions</h1>
      <p className="mt-1 text-sm text-[var(--sea-ink-soft)]">
        Each link opens your monitor with that session <strong className="font-medium text-[var(--sea-ink)]">active</strong>
        — you&apos;ll see a banner and board saves attach to it until you clear it.
      </p>

      {authLoading ? (
        <p className="mt-4 text-sm text-[var(--sea-ink-soft)]">Loading…</p>
      ) : !isAuthenticated ? (
        <p className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--chip-bg)] px-4 py-3 text-sm text-[var(--sea-ink)]">
          <Link to="/sign-in" className="font-semibold text-[var(--lagoon-deep)] hover:underline">
            Sign in
          </Link>{' '}
          to see your sessions.
        </p>
      ) : isPending ? (
        <p className="mt-4 text-sm text-[var(--sea-ink-soft)]">Loading…</p>
      ) : sessions?.length ? (
        <ul className="mt-6 space-y-2">
          {sessions.map((s) => (
            <li
              key={s.id}
              className="rounded-xl border border-[var(--line)] bg-[var(--chip-bg)] px-4 py-3 text-sm"
            >
              <span className="font-medium text-[var(--sea-ink)]">{s.title}</span>
              <span className="mt-1 block text-xs text-[var(--sea-ink-soft)]">
                {s.monitorDisplayName} · {s.catalogMonitorName}
              </span>
              <span className="mt-0.5 block text-xs text-[var(--sea-ink-soft)]">
                {new Date(s.createdAt).toLocaleString()}
              </span>
              <Link
                to="/my-monitors/$userMonitorId"
                params={{ userMonitorId: s.userMonitorId }}
                search={{ sessionId: s.id }}
                className="mt-2 inline-block font-medium text-[var(--lagoon-deep)] hover:underline"
              >
                Open monitor (continue this session)
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-[var(--sea-ink-soft)]">
          No sessions yet. Open one of your monitors, then use <strong>Start session</strong> on that page.
        </p>
      )}
    </div>
  )
}
