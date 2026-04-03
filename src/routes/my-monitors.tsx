import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute, Link, Outlet, useChildMatches, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useAuth } from 'better-convex/react'
import { useCRPC } from '@/lib/convex/crpc'

export const Route = createFileRoute('/my-monitors')({
  component: MyMonitorsLayout,
})

function MyMonitorsLayout() {
  const childMatches = useChildMatches()
  if (childMatches.length > 0) {
    return <Outlet />
  }
  return <MyMonitorsList />
}

function MyMonitorsList() {
  const crpc = useCRPC()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const { isAuthenticated, isLoading: authLoading } = useAuth()
  const { data: catalog, isPending: catalogPending } = useQuery(
    crpc.catalog.listMonitors.queryOptions({}),
  )
  const { data: mine, isPending: minePending } = useQuery({
    ...crpc.catalog.listMyMonitors.queryOptions({}),
    enabled: isAuthenticated,
  })
  const add = useMutation(crpc.catalog.addUserMonitor.mutationOptions())
  const [catalogId, setCatalogId] = useState('')
  const [label, setLabel] = useState('')

  const catalogPendingCombined = catalogPending || minePending || authLoading

  return (
    <div className="page-wrap px-4 pb-8 pt-6">
      <nav className="mb-4 text-sm text-[var(--sea-ink-soft)]">
        <Link to="/" className="text-[var(--lagoon-deep)] hover:underline">
          Home
        </Link>
        <span className="mx-2">/</span>
        <span className="text-[var(--sea-ink)]">My Monitors</span>
      </nav>
      <h1 className="mb-2 text-2xl font-bold text-[var(--sea-ink)]">My Monitors</h1>
      <p className="mb-6 max-w-2xl text-sm text-[var(--sea-ink-soft)]">
        Add each physical set you work on (for example multiple BVM-D24s). Choose the catalog model, give it a name
        you will recognize, then open boards and log measurements against that unit.
      </p>

      {!authLoading && !isAuthenticated ? (
        <p className="rounded-xl border border-[var(--line)] bg-[var(--chip-bg)] px-4 py-3 text-sm text-[var(--sea-ink)]">
          <Link to="/sign-in" className="font-semibold text-[var(--lagoon-deep)] hover:underline">
            Sign in
          </Link>{' '}
          to add monitors and tie sessions to your equipment.
        </p>
      ) : null}

      {isAuthenticated ? (
        <section className="mb-10 rounded-xl border border-[var(--line)] bg-[var(--chip-bg)] p-4 sm:p-5">
          <h2 className="text-base font-semibold text-[var(--sea-ink)]">Add a monitor</h2>
          <p className="mt-1 text-xs text-[var(--sea-ink-soft)]">
            Pick the service-manual model, then name your unit (e.g. &quot;Workbench D24&quot;, &quot;Client rig&quot;).
          </p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
              <span className="text-[var(--sea-ink-soft)]">Model (catalog)</span>
              <select
                value={catalogId}
                onChange={(e) => setCatalogId(e.target.value)}
                className="rounded-lg border border-[var(--line)] bg-[var(--surface-strong)] px-3 py-2 text-[var(--sea-ink)]"
              >
                <option value="">Select…</option>
                {catalog?.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
              <span className="text-[var(--sea-ink-soft)]">Your name for this unit</span>
              <input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Main D24"
                className="rounded-lg border border-[var(--line)] bg-[var(--surface-strong)] px-3 py-2 text-[var(--sea-ink)]"
              />
            </label>
            <button
              type="button"
              disabled={!catalogId || label.trim().length === 0 || add.isPending}
              onClick={() => {
                add.mutate(
                  { catalogMonitorId: catalogId, displayName: label.trim() },
                  {
                    onSuccess: async (res) => {
                      setLabel('')
                      await qc.invalidateQueries({ queryKey: ['convexQuery', 'catalog:listMyMonitors'] })
                      await navigate({
                        to: '/my-monitors/$userMonitorId',
                        params: { userMonitorId: res.userMonitorId },
                        search: { sessionId: undefined },
                      })
                    },
                  },
                )
              }}
              className="shrink-0 rounded-full bg-[var(--lagoon-deep)] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
            >
              {add.isPending ? 'Adding…' : 'Add monitor'}
            </button>
          </div>
          {add.isError ? (
            <p className="mt-2 text-xs text-red-600">Could not add monitor. Try again.</p>
          ) : null}
        </section>
      ) : null}

      <section>
        <h2 className="mb-3 text-lg font-semibold text-[var(--sea-ink)]">Your units</h2>
        {catalogPendingCombined ? (
          <p className="text-sm text-[var(--sea-ink-soft)]">Loading…</p>
        ) : !isAuthenticated ? null : mine?.length ? (
          <ul className="m-0 grid max-w-2xl list-none gap-2 p-0 sm:grid-cols-2">
            {mine.map((m) => (
              <li key={m.id}>
                <Link
                  to="/my-monitors/$userMonitorId"
                  params={{ userMonitorId: m.id }}
                  search={{ sessionId: undefined }}
                  className="block rounded-xl border border-[var(--line)] bg-[var(--chip-bg)] px-4 py-3 no-underline transition hover:border-[var(--chip-line)]"
                >
                  <span className="block font-medium text-[var(--sea-ink)]">{m.displayName}</span>
                  <span className="mt-0.5 block text-sm text-[var(--sea-ink-soft)]">{m.catalogName}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-[var(--sea-ink-soft)]">No monitors yet. Add one above.</p>
        )}
      </section>
    </div>
  )
}
