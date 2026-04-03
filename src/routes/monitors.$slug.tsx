import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link, Outlet, useChildMatches } from '@tanstack/react-router'
import { useCRPC } from '@/lib/convex/crpc'

export const Route = createFileRoute('/monitors/$slug')({
  component: MonitorBoards,
})

function MonitorBoards() {
  const { slug } = Route.useParams()
  const childMatches = useChildMatches()
  const showBoardDetail = childMatches.length > 0

  const crpc = useCRPC()
  const { data: monitor, isPending: monitorPending } = useQuery({
    ...crpc.catalog.getMonitorBySlug.queryOptions({ slug }),
    enabled: !showBoardDetail,
  })
  const { data: boards, isPending: boardsPending } = useQuery({
    ...crpc.catalog.listBoards.queryOptions({ monitorSlug: slug }),
    enabled: !showBoardDetail,
  })

  if (showBoardDetail) {
    return <Outlet />
  }

  const isPending = monitorPending || boardsPending

  return (
    <div className="page-wrap px-4 pb-8 pt-6">
      <nav className="mb-4 text-sm text-[var(--sea-ink-soft)]">
        <Link to="/" className="text-[var(--lagoon-deep)] hover:underline">
          Home
        </Link>
        <span className="mx-2">/</span>
        <span className="text-[var(--sea-ink)]">{slug}</span>
      </nav>
      <h1 className="mb-2 text-2xl font-bold text-[var(--sea-ink)]">Boards (catalog)</h1>
      <p className="mb-4 text-sm text-[var(--sea-ink-soft)]">
        Reference layout from the Operation & Maintenance Manual. BUF is 24″ only where noted.
      </p>
      <p className="mb-6 text-sm text-[var(--sea-ink-soft)]">
        To log work against <em>your</em> set, add it under{' '}
        <Link to="/my-monitors" className="font-medium text-[var(--lagoon-deep)] hover:underline">
          My Monitors
        </Link>
        .
      </p>
      {isPending ? (
        <p className="text-sm text-[var(--sea-ink-soft)]">Loading…</p>
      ) : monitor == null ? (
        <p className="max-w-xl text-sm text-[var(--sea-ink)]">
          No monitor with slug <span className="font-mono">{slug}</span> in the catalog. Go to{' '}
          <Link to="/" className="font-medium text-[var(--lagoon-deep)] underline-offset-2 hover:underline">
            Home
          </Link>{' '}
          and run <strong>Seed BVM-D24 catalog (once)</strong> if you have not already.
        </p>
      ) : (
        <ul className="m-0 grid max-w-2xl list-none gap-2 p-0 sm:grid-cols-2">
          {boards?.map((b) => (
            <li key={b.id}>
              <Link
                to="/monitors/$slug/boards/$boardId"
                params={{ slug, boardId: b.id }}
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
      )}
    </div>
  )
}
