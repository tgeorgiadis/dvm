import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute, Link, Outlet, useChildMatches, useNavigate } from '@tanstack/react-router'
import { useAuth } from 'better-convex/react'
import { useState } from 'react'
import { ActiveSessionBanner } from '@/components/active-session-banner'
import { monitorRouteSearch } from '@/lib/monitorRouteSearch'
import { useCRPC } from '@/lib/convex/crpc'

export const Route = createFileRoute('/my-monitors/$userMonitorId')({
  validateSearch: monitorRouteSearch,
  component: UserMonitorBoards,
})

function UserMonitorBoards() {
  const { userMonitorId } = Route.useParams()
  const { sessionId } = Route.useSearch()
  const navigate = useNavigate()
  const childMatches = useChildMatches()
  const showBoardDetail = childMatches.length > 0
  const crpc = useCRPC()
  const qc = useQueryClient()
  const { isAuthenticated, isLoading: authLoading } = useAuth()

  const { data: unit, isPending: unitPending } = useQuery({
    ...crpc.catalog.getUserMonitor.queryOptions({ userMonitorId }),
    enabled: !showBoardDetail,
  })
  const catalogSlug = unit?.catalogSlug
  const { data: boards, isPending: boardsPending } = useQuery({
    ...crpc.catalog.listBoards.queryOptions({ monitorSlug: catalogSlug ?? 'bvm-d24' }),
    enabled: !showBoardDetail && catalogSlug != null,
  })

  const createSession = useMutation({
    ...crpc.measurements.createSession.mutationOptions(),
    onSuccess: async (data) => {
      await qc.invalidateQueries({ queryKey: ['convexQuery', 'measurements:listMySessions'] })
      await navigate({
        to: '/my-monitors/$userMonitorId',
        params: { userMonitorId },
        search: { sessionId: data.sessionId },
        replace: true,
      })
    },
  })
  const [sessionTitle, setSessionTitle] = useState('')

  if (showBoardDetail) {
    return <Outlet />
  }

  if (!authLoading && !isAuthenticated) {
    return (
      <div className="page-wrap px-4 pb-8 pt-6">
        <nav className="mb-4 text-sm text-[var(--sea-ink-soft)]">
          <Link to="/" className="text-[var(--lagoon-deep)] hover:underline">
            Home
          </Link>
          <span className="mx-2">/</span>
          <Link to="/my-monitors" className="text-[var(--lagoon-deep)] hover:underline">
            My Monitors
          </Link>
        </nav>
        <p className="max-w-xl text-sm text-[var(--sea-ink)]">
          <Link to="/sign-in" className="font-medium text-[var(--lagoon-deep)] hover:underline">
            Sign in
          </Link>{' '}
          to open this monitor.{' '}
          <Link to="/my-monitors" className="text-[var(--lagoon-deep)] hover:underline">
            Back to My Monitors
          </Link>
        </p>
      </div>
    )
  }

  const isPending = unitPending || boardsPending

  return (
    <div className="page-wrap px-4 pb-8 pt-6">
      <nav className="mb-4 text-sm text-[var(--sea-ink-soft)]">
        <Link to="/" className="text-[var(--lagoon-deep)] hover:underline">
          Home
        </Link>
        <span className="mx-2">/</span>
        <Link to="/my-monitors" className="text-[var(--lagoon-deep)] hover:underline">
          My Monitors
        </Link>
        <span className="mx-2">/</span>
        <span className="text-[var(--sea-ink)]">{unit?.displayName ?? '…'}</span>
      </nav>

      {isAuthenticated && unit == null && !unitPending ? (
        <p className="max-w-xl text-sm text-[var(--sea-ink)]">
          This monitor was not found.{' '}
          <Link to="/my-monitors" className="font-medium text-[var(--lagoon-deep)] hover:underline">
            Back to My Monitors
          </Link>
        </p>
      ) : null}

      {unit ? (
        <>
          <h1 className="mb-1 text-2xl font-bold text-[var(--sea-ink)]">{unit.displayName}</h1>
          <p className="mb-6 text-sm text-[var(--sea-ink-soft)]">
            {unit.catalogName} · boards from service manual layout. BUF is 24″ only where noted.
          </p>

          <ActiveSessionBanner userMonitorId={userMonitorId} sessionId={sessionId} />

          <section className="mb-8 rounded-xl border border-[var(--line)] bg-[var(--chip-bg)] p-4">
            <h2 className="text-sm font-semibold text-[var(--sea-ink)]">
              {sessionId ? 'Start another session' : 'Measurement sessions'}
            </h2>
            <p className="mt-1 text-xs text-[var(--sea-ink-soft)]">
              {sessionId
                ? 'The banner above is the session your saves use. Create a new one here if you want to switch.'
                : 'Create a session to group readings for this unit. After you start one, it becomes active (see banner) and board saves attach to it.'}{' '}
              View all on{' '}
              <Link to="/sessions" className="text-[var(--lagoon-deep)] hover:underline">
                Sessions
              </Link>
              .
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                value={sessionTitle}
                onChange={(e) => setSessionTitle(e.target.value)}
                placeholder="Session title (e.g. Recap Jan 2026)"
                className="min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-[var(--surface-strong)] px-3 py-2 text-sm"
              />
              <button
                type="button"
                disabled={sessionTitle.trim().length === 0 || createSession.isPending}
                onClick={() => {
                  createSession.mutate(
                    { userMonitorId, title: sessionTitle.trim() },
                    {
                      onSuccess: () => setSessionTitle(''),
                    },
                  )
                }}
                className="rounded-full bg-[var(--lagoon-deep)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
              >
                {createSession.isPending ? 'Creating…' : 'Start session'}
              </button>
            </div>
            {createSession.isError ? (
              <p className="mt-2 text-xs text-red-600">Sign in required or request failed.</p>
            ) : null}
            {createSession.isSuccess ? (
              <p className="mt-2 text-xs text-emerald-700">
                Session created and set as active — open a board to log measurements under it.
              </p>
            ) : null}
          </section>
        </>
      ) : null}

      {isPending ? (
        <p className="text-sm text-[var(--sea-ink-soft)]">Loading…</p>
      ) : unit && boards?.length ? (
        <ul className="m-0 grid max-w-2xl list-none gap-2 p-0 sm:grid-cols-2">
          {boards.map((b) => (
            <li key={b.id}>
              <Link
                to="/my-monitors/$userMonitorId/boards/$boardId"
                params={{ userMonitorId, boardId: b.id }}
                search={{ sessionId }}
                className="block rounded-xl border border-[var(--line)] bg-[var(--chip-bg)] px-4 py-3 no-underline transition hover:border-[var(--chip-line)]"
              >
                <span className="font-mono font-semibold text-[var(--sea-ink)]">{b.code}</span>
                <span className="ml-2 text-sm text-[var(--sea-ink-soft)]">{b.name}</span>
                {b.twentyFourInchOnly ? (
                  <span className="mt-1 block text-xs text-amber-800 dark:text-amber-200">24″ only</span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      ) : unit ? (
        <p className="text-sm text-[var(--sea-ink-soft)]">No boards for this catalog model.</p>
      ) : null}
    </div>
  )
}
