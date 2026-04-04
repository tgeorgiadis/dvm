import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { PlacementCapacitanceLog } from '@/components/placement-capacitance-log'
import { PlacementEsrLog } from '@/components/placement-esr-log'
import { digiKeyProductSearchUrl } from '@/lib/digikeyBomCsv'
import { placementSupportsEsr } from '@/lib/placementSupportsEsr'
import { useCRPC } from '@/lib/convex/crpc'

export const Route = createFileRoute('/components/$componentId')({
  validateSearch: (search: Record<string, unknown>) => ({
    um: typeof search.um === 'string' && search.um.length > 0 ? search.um : undefined,
    sessionId:
      typeof search.sessionId === 'string' && search.sessionId.length > 0
        ? search.sessionId
        : undefined,
  }),
  component: ComponentDetail,
})

function ComponentDetail() {
  const { componentId } = Route.useParams()
  const { um, sessionId } = Route.useSearch()
  const crpc = useCRPC()
  const { data: c, isPending } = useQuery(crpc.catalog.getComponent.queryOptions({ componentId }))

  if (isPending) {
    return <p className="page-wrap px-4 py-8 text-sm text-[var(--sea-ink-soft)]">Loading…</p>
  }
  if (!c) {
    return (
      <p className="page-wrap px-4 py-8 text-sm text-[var(--sea-ink-soft)]">Component not found.</p>
    )
  }

  return (
    <div className="page-wrap px-4 pb-8 pt-6">
      <nav className="mb-4 text-sm text-[var(--sea-ink-soft)]">
        {um ? (
          <Link
            to="/my-monitors/$userMonitorId/boards/$boardId"
            params={{ userMonitorId: um, boardId: c.boardId }}
            search={{ sessionId }}
            className="text-[var(--lagoon-deep)] hover:underline"
          >
            ← Back to board
          </Link>
        ) : (
          <Link
            to="/monitors/$slug/boards/$boardId"
            params={{ slug: c.monitorSlug, boardId: c.boardId }}
            className="text-[var(--lagoon-deep)] hover:underline"
          >
            ← Back to board
          </Link>
        )}
      </nav>
      <h1 className="font-mono text-3xl font-bold text-[var(--sea-ink)]">{c.refDes}</h1>
      <p className="mt-1 text-sm text-[var(--sea-ink-soft)]">
        {c.kind} · {c.nominalDisplay ?? 'no nominal on file'}
      </p>
      {c.partNumber ? (
        <p className="mt-2 font-mono text-sm text-[var(--sea-ink)]">
          Sony Part No. {c.partNumber}
        </p>
      ) : null}
      {c.supplierRefs?.digikey?.partNumber ? (
        <p className="mt-2 text-sm">
          <a
            href={
              c.supplierRefs.digikey.productUrl ??
              digiKeyProductSearchUrl(c.supplierRefs.digikey.partNumber)
            }
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--lagoon-deep)] underline-offset-2 hover:underline"
          >
            DigiKey: {c.supplierRefs.digikey.partNumber}
          </a>
          {c.supplierRefs.matchMeta?.note ? (
            <span className="mt-1 block text-xs text-[var(--sea-ink-soft)]">
              {c.supplierRefs.matchMeta.source === 'digikey_api' ? 'Catalog match (API)' : 'Curated'}
              {c.supplierRefs.needsReview ? ' · review suggested' : ''}
            </span>
          ) : null}
        </p>
      ) : null}
      {c.datasheetUrl ? (
        <p className="mt-2 text-sm">
          <a
            href={c.datasheetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--lagoon-deep)] underline-offset-2 hover:underline"
          >
            Datasheet
          </a>
        </p>
      ) : null}
      {c.notes ? <p className="mt-2 text-sm text-[var(--sea-ink-soft)]">{c.notes}</p> : null}

      <div className="mt-8 flex max-w-md flex-col gap-4">
        <PlacementCapacitanceLog placementId={componentId} sessionId={sessionId} />
        {placementSupportsEsr(c.kind, c.esrLimitMicroohms) ? (
          <PlacementEsrLog
            placementId={componentId}
            esrLimitMicroohms={c.esrLimitMicroohms}
            sessionId={sessionId}
            catalogPart={{
              esrLimitMicroohms: c.esrLimitMicroohms,
              capacitancePicofarads: c.capacitancePicofarads,
              voltageRating: c.voltageRating,
              nominalDisplay: c.nominalDisplay,
            }}
          />
        ) : null}
      </div>
    </div>
  )
}
