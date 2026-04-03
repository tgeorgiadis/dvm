import { useMutation, useQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useCRPC } from '@/lib/convex/crpc'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  const crpc = useCRPC()
  const { data: monitors, isPending } = useQuery(crpc.catalog.listMonitors.queryOptions({}))
  const seed = useMutation(crpc.catalog.seedD24IfEmpty.mutationOptions())
  const syncCatalog = useMutation(crpc.catalog.syncD24Catalog.mutationOptions())

  return (
    <div className="page-wrap px-4 pb-8 pt-6">
      <div className="mb-6 rounded-xl border border-amber-200/80 bg-amber-50/90 p-4 text-sm text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-100">
        <strong className="font-semibold">Safety:</strong> CRT monitors use lethal voltages. This app is a personal
        logbook for measurements. Only qualified personnel should work inside these sets.
      </div>

      <section className="island-shell rise-in relative overflow-hidden rounded-[2rem] px-6 py-10 sm:px-10 sm:py-14">
        <p className="island-kicker mb-3">DVM</p>
        <h1 className="display-title mb-5 max-w-3xl text-4xl font-bold leading-[1.02] tracking-tight text-[var(--sea-ink)] sm:text-5xl">
          Debug Video Monitor
        </h1>
        <p className="mb-6 max-w-2xl text-base text-[var(--sea-ink-soft)] sm:text-lg">
          Log component measurements against boards from the service-manual catalog. Heuristic hints use nominal
          values and tolerance on file. Add each physical set under{' '}
          <Link to="/my-monitors" className="font-medium text-[var(--lagoon-deep)] underline-offset-2 hover:underline">
            My Monitors
          </Link>{' '}
          so sessions stay tied to the right chassis.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/my-monitors"
            className="rounded-full border border-[color-mix(in_oklab,var(--lagoon-deep)_32%,transparent)] bg-[color-mix(in_oklab,var(--lagoon-deep)_12%,transparent)] px-5 py-2.5 text-sm font-semibold text-[var(--lagoon-deep)] no-underline transition hover:-translate-y-0.5 hover:bg-[color-mix(in_oklab,var(--lagoon-deep)_20%,transparent)]"
          >
            My Monitors
          </Link>
          <button
            type="button"
            disabled={seed.isPending}
            onClick={() => seed.mutate({})}
            className="rounded-full border border-[color-mix(in_oklab,var(--lagoon-deep)_28%,transparent)] bg-white/70 px-5 py-2.5 text-sm font-semibold text-[var(--lagoon-deep)] transition hover:-translate-y-0.5 hover:bg-white/95 disabled:opacity-50 dark:bg-white/5 dark:hover:bg-white/10"
          >
            {seed.isPending ? 'Seeding…' : 'Seed BVM-D24 catalog (once)'}
          </button>
          <button
            type="button"
            disabled={syncCatalog.isPending}
            onClick={() => syncCatalog.mutate({})}
            className="rounded-full border border-[color-mix(in_oklab,var(--lagoon-deep)_30%,transparent)] bg-white/60 px-5 py-2.5 text-sm font-semibold text-[var(--lagoon-deep)] transition hover:-translate-y-0.5 hover:bg-white/90 disabled:opacity-50 dark:bg-white/5 dark:hover:bg-white/10"
          >
            {syncCatalog.isPending ? 'Syncing…' : 'Sync / refresh D24 catalog'}
          </button>
          {seed.data?.seeded === true && (
            <span className="self-center text-sm text-[var(--sea-ink-soft)]">Catalog created.</span>
          )}
          {syncCatalog.data != null && (
            <span className="self-center text-sm text-[var(--sea-ink-soft)]">
              Boards saved
              {syncCatalog.data.boardsCreated > 0 ? ` (${syncCatalog.data.boardsCreated} new).` : '.'} Component BOM
              sync scheduled in the background (~{Math.ceil(syncCatalog.data.componentRowsTotal / syncCatalog.data.componentChunkSize)}{' '}
              batches, {syncCatalog.data.componentRowsTotal} rows). Refresh in a few seconds.
            </span>
          )}
        </div>
      </section>

      <section className="mt-10">
        <h2 className="mb-2 text-lg font-semibold text-[var(--sea-ink)]">Catalog models</h2>
        <p className="mb-4 text-sm text-[var(--sea-ink-soft)]">
          These are reference designs from the manual. Your working sets live under My Monitors.
        </p>
        {isPending ? (
          <p className="text-sm text-[var(--sea-ink-soft)]">Loading…</p>
        ) : monitors?.length ? (
          <ul className="m-0 list-none space-y-2 p-0">
            {monitors.map((m) => (
              <li key={m.id} className="text-sm">
                <span className="font-medium text-[var(--sea-ink)]">{m.name}</span>
                <span className="ml-2 text-[var(--sea-ink-soft)]">({m.slug})</span>
                <span className="ml-2 text-[var(--sea-ink-soft)]">— add under </span>
                <Link to="/my-monitors" className="text-[var(--lagoon-deep)] hover:underline">
                  My Monitors
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-[var(--sea-ink-soft)]">
            No catalog yet. Run <strong>Seed BVM-D24 catalog</strong> above.
          </p>
        )}
      </section>
    </div>
  )
}
