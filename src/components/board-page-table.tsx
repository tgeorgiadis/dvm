import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, ExternalLink, Eye, Trash2 } from 'lucide-react'
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react'
import { BoardDiagramPanel } from '@/components/board-diagram-panel'
import { ActiveSessionBanner } from '@/components/active-session-banner'
import { PlacementCapacitanceLog } from '@/components/placement-capacitance-log'
import { PlacementEsrLog } from '@/components/placement-esr-log'
import { placementSupportsEsr } from '@/lib/placementSupportsEsr'
import { useCRPC } from '@/lib/convex/crpc'
import { getBoardDiagramBundle } from '@/lib/boardDiagramConfig'
import {
  buildDigiKeyBomCsv,
  digiKeyProductSearchUrl,
  downloadTextFile,
} from '@/lib/digikeyBomCsv'
import {
  esrIndicatorMeta,
  microOhmsFromStoredValue,
} from '../../convex/lib/componentMeasureIndicator'
import { formatMicroohmsAsOhm } from '@/lib/formatEsr'
import { indicatorDotClass, type MeasureIndicatorKind } from '@/lib/measureIndicatorDot'

/** Subset of list row fields used to recompute ESR dot when the server omitted `indicator`. */
type CatalogEsrFields = {
  esrLimitMicroohms: number | null
  capacitancePicofarads: number | null
  voltageRating: string | null
  nominalDisplay: string | null
}

/** Catalog `capacitancePicofarads` (pF) from Convex — same convention as seed / manual BOM. */
function formatCatalogCapacitancePicofarads(picofarads: number | null | undefined): string {
  if (picofarads == null || !Number.isFinite(picofarads) || picofarads <= 0) return '—'
  if (picofarads >= 1_000_000) {
    const uf = picofarads / 1_000_000
    const s = Number.isInteger(uf) ? String(uf) : uf.toFixed(2).replace(/\.?0+$/, '')
    return `${s} µF`
  }
  if (picofarads >= 1_000) {
    const nf = picofarads / 1_000
    const s = Number.isInteger(nf) ? String(nf) : nf.toFixed(2).replace(/\.?0+$/, '')
    return `${s} nF`
  }
  return `${Math.round(picofarads)} pF`
}

/** Sticky thead inside the table scroll panel only (`overflow-auto` ancestor — viewport sticky breaks with `overflow-x-auto`). */
const theadStickyCell =
  'sticky top-0 z-30 bg-[var(--chip-bg)] shadow-[0_1px_0_0_var(--line)]'

export type BoardComponentLinkSearch = { um?: string; sessionId?: string }

type LastMeas = {
  createdAt: string
  measurementKind: string
  value: unknown
}

type MeasurementIndicator = { kind: MeasureIndicatorKind; title: string; referenceLine?: string }

/** Latest row from `myLatestMeasurementByComponent` (includes per-kind last values). */
type PlacementLatest = LastMeas & {
  lastCapacitance: {
    measurementId: string
    value: unknown
    createdAt: string
    indicator: MeasurementIndicator | null
  } | null
  lastEsr: {
    measurementId: string
    value: unknown
    createdAt: string
    indicator: MeasurementIndicator | null
  } | null
}

function formatStoredCapacitance(value: unknown): string | null {
  if (!value || typeof value !== 'object' || value === null || !('picofarads' in value)) return null
  const pf = Number((value as { picofarads: number }).picofarads)
  if (Number.isNaN(pf)) return null
  return `${(pf / 1_000_000).toFixed(2)} µF`
}

function formatStoredEsr(value: unknown): string | null {
  if (!value || typeof value !== 'object' || value === null || !('microOhms' in value)) return null
  const u = Number((value as { microOhms: number }).microOhms)
  if (Number.isNaN(u)) return null
  return formatMicroohmsAsOhm(u)
}

function MeasurementDeleteButton({ measurementId }: { measurementId: string }) {
  const crpc = useCRPC()
  const qc = useQueryClient()
  const del = useMutation({
    ...crpc.measurements.softDeleteMeasurement.mutationOptions(),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['convexQuery', 'catalog:myLatestMeasurementByComponent'] })
    },
  })
  return (
    <button
      type="button"
      aria-label="Remove this measurement"
      title="Remove measurement"
      disabled={del.isPending}
      onClick={(e) => {
        e.stopPropagation()
        if (
          window.confirm(
            'Remove this measurement? It will disappear from your last-measured values (you can log a new one anytime).',
          )
        ) {
          del.mutate({ measurementId })
        }
      }}
      className="inline-flex shrink-0 rounded p-0.5 text-[var(--sea-ink-soft)] opacity-70 hover:bg-red-500/15 hover:text-red-600 hover:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-red-500/50 disabled:opacity-40"
    >
      <Trash2 className="size-3.5" aria-hidden />
    </button>
  )
}

function LastMeasuredCapDisplay({
  storedValue,
  indicator,
  measurementId,
}: {
  storedValue: unknown
  indicator: MeasurementIndicator | null | undefined
  measurementId?: string | null
}) {
  const text = formatStoredCapacitance(storedValue) ?? '—'
  return (
    <>
      <span className="tabular-nums">{text}</span>
      {indicator ? (
        <span
          className={`inline-block size-2.5 shrink-0 rounded-full ${indicatorDotClass(indicator.kind)}`}
          title={indicator.title}
          role="img"
          aria-label={indicator.title}
        />
      ) : null}
      {measurementId ? <MeasurementDeleteButton measurementId={measurementId} /> : null}
    </>
  )
}

function LastMeasuredEsrDisplay({
  storedValue,
  indicator,
  measurementId,
  catalogPart,
}: {
  storedValue: unknown
  indicator: MeasurementIndicator | null | undefined
  measurementId?: string | null
  /** When the query omits `indicator`, recompute from the same catalog row as the table (C/V/nominal). */
  catalogPart?: CatalogEsrFields | null
}) {
  const text = formatStoredEsr(storedValue) ?? '—'
  const effectiveIndicator =
    indicator ??
    (catalogPart != null
      ? (() => {
          const u = microOhmsFromStoredValue(storedValue)
          if (u == null) return null
          return esrIndicatorMeta({
            esrLimitMicroohms: catalogPart.esrLimitMicroohms,
            capacitancePicofarads: catalogPart.capacitancePicofarads,
            voltageRating: catalogPart.voltageRating,
            nominalDisplay: catalogPart.nominalDisplay,
            measuredMicroohms: u,
          })
        })()
      : null)
  return (
    <span className="flex flex-col gap-0.5">
      <span className="inline-flex flex-wrap items-center gap-2">
        <span className="tabular-nums">{text}</span>
        {effectiveIndicator ? (
          <span
            className={`inline-block size-2.5 shrink-0 rounded-full ${indicatorDotClass(effectiveIndicator.kind)}`}
            title={
              effectiveIndicator.referenceLine
                ? `${effectiveIndicator.title}\n${effectiveIndicator.referenceLine}`
                : effectiveIndicator.title
            }
            role="img"
            aria-label={
              effectiveIndicator.referenceLine
                ? `${effectiveIndicator.title} ${effectiveIndicator.referenceLine}`
                : effectiveIndicator.title
            }
          />
        ) : null}
        {measurementId ? <MeasurementDeleteButton measurementId={measurementId} /> : null}
      </span>
    </span>
  )
}

function formatLastMeasurement(last: LastMeas) {
  const v = last.value
  if (last.measurementKind === 'capacitance' && v && typeof v === 'object' && v !== null && 'picofarads' in v) {
    const pf = Number((v as { picofarads: number }).picofarads)
    if (!Number.isNaN(pf)) return `${(pf / 1_000_000).toFixed(2)} µF (capacitance)`
  }
  if (last.measurementKind === 'esr' && v && typeof v === 'object' && v !== null && 'microOhms' in v) {
    const u = Number((v as { microOhms: number }).microOhms)
    if (!Number.isNaN(u)) return `${formatMicroohmsAsOhm(u)} (ESR)`
  }
  return last.measurementKind
}

/** Resolve last cap / ESR from API fields, or fall back to the top-level “latest” row when it matches that kind. */
function resolveLastCapEsr(last: PlacementLatest): {
  cap: {
    measurementId: string | null
    value: unknown
    createdAt: string
    indicator: MeasurementIndicator | null
  } | null
  esr: {
    measurementId: string | null
    value: unknown
    createdAt: string
    indicator: MeasurementIndicator | null
  } | null
} {
  const kind = String(last.measurementKind ?? '')
    .toLowerCase()
    .trim()
  const cap =
    last.lastCapacitance ??
    (kind === 'capacitance'
      ? { measurementId: null, value: last.value, createdAt: last.createdAt, indicator: null }
      : null)
  const esr =
    last.lastEsr ??
    (kind === 'esr' ? { measurementId: null, value: last.value, createdAt: last.createdAt, indicator: null } : null)
  return { cap, esr }
}

type SortColumn = 'refDes' | 'kind'

function compareRefDes(a: string, b: string) {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
}

function compareKind(a: string, b: string) {
  return a.localeCompare(b, undefined, { sensitivity: 'base' })
}

/** Human-readable label for a catalog kind slug (e.g. electrolytic → Electrolytic). */
function formatKindLabel(kind: string): string {
  return kind
    .split('_')
    .map((w) => (w.length === 0 ? w : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()))
    .join(' ')
}

type Props = {
  boardId: string
  breadcrumb: ReactNode
  componentSearch?: BoardComponentLinkSearch
  /** When set with sessionId, shows which session receives new saves (My monitors flow). */
  userMonitorId?: string
  sessionId?: string
}

export function BoardPageTable({ boardId, breadcrumb, componentSearch, userMonitorId, sessionId }: Props) {
  const crpc = useCRPC()
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [highlightedRefDes, setHighlightedRefDes] = useState<string | null>(null)
  const [sort, setSort] = useState<{ column: SortColumn; dir: 'asc' | 'desc' }>({
    column: 'refDes',
    dir: 'asc',
  })
  const [kindFilter, setKindFilter] = useState<'all' | string>('all')
  /** When false: table shows last measurements only (readability). When true: inline µF/ESR inputs. */
  const [measurementMode, setMeasurementMode] = useState(false)

  const { data: board, isPending: boardPending } = useQuery(
    crpc.catalog.getBoard.queryOptions({ boardId }),
  )
  const diagramBundle = board != null ? getBoardDiagramBundle(board.code) : null

  const { data: components, isPending } = useQuery(
    crpc.catalog.listComponents.queryOptions({ boardId }),
  )
  const { data: orderList } = useQuery(crpc.catalog.orderListForBoard.queryOptions({ boardId }))

  const kindOptions = useMemo(() => {
    if (!components?.length) return []
    const set = new Set<string>()
    for (const c of components) set.add(c.kind)
    return [...set].sort((a, b) => compareKind(a, b))
  }, [components])

  const filteredComponents = useMemo(() => {
    if (!components?.length) return components ?? []
    if (kindFilter === 'all') return components
    return components.filter((c) => c.kind === kindFilter)
  }, [components, kindFilter])

  const sorted = useMemo(() => {
    if (!filteredComponents.length) return filteredComponents
    const mult = sort.dir === 'asc' ? 1 : -1
    return [...filteredComponents].sort((a, b) => {
      if (sort.column === 'kind') {
        const byKind = compareKind(a.kind, b.kind) * mult
        if (byKind !== 0) return byKind
        return compareRefDes(a.refDes, b.refDes)
      }
      const byRef = compareRefDes(a.refDes, b.refDes) * mult
      if (byRef !== 0) return byRef
      return compareKind(a.kind, b.kind)
    })
  }, [filteredComponents, sort])

  const toggleSort = (column: SortColumn) => {
    setSort((s) =>
      s.column === column ? { column, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { column, dir: 'asc' },
    )
  }

  const ids = filteredComponents.map((c) => c.id)
  const { data: latest } = useQuery({
    ...crpc.catalog.myLatestMeasurementByComponent.queryOptions({
      placementIds: ids,
    }),
    enabled: ids.length > 0,
  })

  const componentLinkSearch = {
    um:
      componentSearch?.um != null && componentSearch.um !== '' ? componentSearch.um : undefined,
    sessionId:
      componentSearch?.sessionId != null && componentSearch.sessionId !== ''
        ? componentSearch.sessionId
        : undefined,
  }

  useEffect(() => {
    if (kindFilter !== 'all' && !kindOptions.includes(kindFilter)) {
      setKindFilter('all')
    }
  }, [kindFilter, kindOptions])

  const partsTableBlock = (
    <>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h1 className="text-xl font-bold text-[var(--sea-ink)]">Components</h1>
        <div className="flex flex-wrap items-center gap-2">
          {orderList != null && orderList.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                const csv = buildDigiKeyBomCsv(orderList)
                const safeCode = board?.code?.replace(/[^\w-]+/g, '_') ?? 'board'
                downloadTextFile(`digikey-bom-${safeCode}.csv`, csv)
              }}
              className="rounded-lg border border-[var(--line)] bg-[var(--chip-bg)] px-3 py-1.5 text-sm font-medium text-[var(--sea-ink)] hover:bg-[var(--chip-bg)]/80"
            >
              Export DigiKey BOM (CSV)
            </button>
          ) : null}
          <button
            type="button"
            aria-pressed={measurementMode}
            onClick={() => setMeasurementMode((m) => !m)}
            className={
              measurementMode
                ? 'rounded-xl border-2 border-[var(--lagoon-deep)] bg-[var(--lagoon-deep)]/12 px-4 py-2 text-sm font-semibold text-[var(--lagoon-deep)] shadow-sm hover:bg-[var(--lagoon-deep)]/18 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--lagoon-deep)]'
                : 'rounded-xl bg-[var(--lagoon-deep)] px-4 py-2 text-sm font-semibold text-white shadow-md hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--lagoon-deep)]'
            }
          >
            {measurementMode ? 'Exit measurement mode' : 'Enter measurement mode'}
          </button>
        </div>
      </div>
      <p className="mb-3 text-xs leading-snug text-[var(--sea-ink-soft)]">
        Sort via <span className="text-[var(--sea-ink)]">Ref</span> /{' '}
        <span className="text-[var(--sea-ink)]">Kind</span> headers. Chevron expands details; link there opens a standalone
        page.
        {measurementMode
          ? ' Enter µF/ESR in the table.'
          : diagramBundle != null
            ? ' Last measured values shown until you enter measurement mode.'
            : null}
      </p>
      {kindOptions.length > 1 ? (
        <div
          className="mb-3 flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Filter by part kind"
        >
          <span className="text-sm text-[var(--sea-ink-soft)]">Kind</span>
          <button
            type="button"
            onClick={() => setKindFilter('all')}
            className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors ${
              kindFilter === 'all'
                ? 'border-[var(--lagoon-deep)] bg-[var(--lagoon-deep)]/10 text-[var(--sea-ink)]'
                : 'border-[var(--line)] bg-[var(--chip-bg)] text-[var(--sea-ink)] hover:bg-[var(--chip-bg)]/80'
            }`}
          >
            All
          </button>
          {kindOptions.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKindFilter(k)}
              className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors ${
                kindFilter === k
                  ? 'border-[var(--lagoon-deep)] bg-[var(--lagoon-deep)]/10 text-[var(--sea-ink)]'
                  : 'border-[var(--line)] bg-[var(--chip-bg)] text-[var(--sea-ink)] hover:bg-[var(--chip-bg)]/80'
              }`}
            >
              {formatKindLabel(k)}
            </button>
          ))}
        </div>
      ) : null}
      {isPending ? (
        <p className="text-sm text-[var(--sea-ink-soft)]">Loading…</p>
      ) : (
        <div className="rounded-xl border border-[var(--line)]">
          <div
            className="max-h-[min(70vh,calc(100dvh-10rem))] overflow-auto"
            role="region"
            aria-label="Components table"
          >
          <table className="w-full min-w-[56rem] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--line)]">
                <th className={`${theadStickyCell} w-px whitespace-nowrap px-2 py-2 font-semibold`} scope="col">
                  Show
                </th>
                <th
                  className={`${theadStickyCell} px-3 py-2`}
                  scope="col"
                  aria-sort={
                    sort.column === 'refDes'
                      ? sort.dir === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('refDes')}
                    className="inline-flex items-center gap-1 font-semibold text-[var(--sea-ink)] hover:text-[var(--lagoon-deep)]"
                  >
                    Ref
                    {sort.column === 'refDes' ? (
                      sort.dir === 'asc' ? (
                        <ArrowUp className="size-3.5 opacity-70" aria-hidden />
                      ) : (
                        <ArrowDown className="size-3.5 opacity-70" aria-hidden />
                      )
                    ) : null}
                  </button>
                </th>
                <th className={`${theadStickyCell} px-3 py-2 font-semibold`} scope="col">
                  Part No.
                </th>
                <th className={`${theadStickyCell} px-3 py-2 font-semibold`} scope="col">
                  DigiKey
                </th>
                <th
                  className={`${theadStickyCell} px-3 py-2`}
                  scope="col"
                  aria-sort={
                    sort.column === 'kind'
                      ? sort.dir === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('kind')}
                    className="inline-flex items-center gap-1 font-semibold text-[var(--sea-ink)] hover:text-[var(--lagoon-deep)]"
                  >
                    Kind
                    {sort.column === 'kind' ? (
                      sort.dir === 'asc' ? (
                        <ArrowUp className="size-3.5 opacity-70" aria-hidden />
                      ) : (
                        <ArrowDown className="size-3.5 opacity-70" aria-hidden />
                      )
                    ) : null}
                  </button>
                </th>
                <th className={`${theadStickyCell} px-3 py-2 font-semibold`} scope="col">
                  Nominal
                </th>
                <th className={`${theadStickyCell} px-3 py-2 font-semibold`} scope="col" title="Structured capacitance from catalog">
                  Cap
                </th>
                <th className={`${theadStickyCell} px-3 py-2 font-semibold`} scope="col" title="Rated voltage from catalog">
                  V
                </th>
                <th className={`${theadStickyCell} px-3 py-2 font-semibold`} scope="col">
                  Tol ±
                </th>
                <th className={`${theadStickyCell} px-2 py-2 font-semibold`} scope="col">
                  {measurementMode ? 'Measured µF' : 'Last Measured µF'}
                </th>
                <th className={`${theadStickyCell} px-2 py-2 font-semibold`} scope="col">
                  {measurementMode ? 'Measured ESR' : 'Last Measured ESR'}
                </th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((c) => {
                const last = latest?.[c.id] as PlacementLatest | null | undefined
                const capEsr: ReturnType<typeof resolveLastCapEsr> = last
                  ? resolveLastCapEsr(last)
                  : { cap: null, esr: null }
                const open = expandedId === c.id
                const showEsr = placementSupportsEsr(c.kind, c.esrLimitMicroohms)
                return (
                  <Fragment key={c.id}>
                    <tr
                      className={`border-b border-[var(--line)] transition-colors last:border-0 hover:bg-[var(--chip-bg)]/70 ${
                        open ? 'bg-[var(--chip-bg)]/40' : ''
                      } ${
                        diagramBundle != null && highlightedRefDes === c.refDes
                          ? 'bg-amber-400/10 ring-1 ring-amber-400/40 ring-inset'
                          : ''
                      } cursor-pointer`}
                      onClick={() => setExpandedId((id) => (id === c.id ? null : c.id))}
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          setExpandedId((id) => (id === c.id ? null : c.id))
                        }
                      }}
                    >
                      <td className="px-2 py-2 align-middle" onClick={(e) => e.stopPropagation()}>
                        {diagramBundle != null ? (
                          <button
                            type="button"
                            aria-pressed={highlightedRefDes === c.refDes}
                            aria-label={`Show ${c.refDes} on board diagram`}
                            title="Show on board diagram"
                            onClick={() => setHighlightedRefDes(c.refDes)}
                            className={`inline-flex shrink-0 items-center justify-center rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--lagoon-deep)] ${
                              highlightedRefDes === c.refDes
                                ? 'border-amber-400/60 bg-amber-400/15 text-[var(--sea-ink)]'
                                : 'border-[var(--line)] bg-[var(--chip-bg)] text-[var(--sea-ink)] hover:bg-[var(--chip-bg)]/80'
                            }`}
                          >
                            <Eye className="size-3.5 shrink-0" aria-hidden />
                          </button>
                        ) : (
                          <span className="text-[var(--sea-ink-soft)]">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2 font-mono">
                        <span className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            aria-expanded={open}
                            aria-label={open ? 'Collapse details' : 'Expand details'}
                            onClick={(ev) => {
                              ev.stopPropagation()
                              setExpandedId((id) => (id === c.id ? null : c.id))
                            }}
                            className="shrink-0 rounded p-0.5 text-[var(--sea-ink-soft)] hover:bg-[var(--chip-bg)] hover:text-[var(--sea-ink)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--lagoon-deep)]"
                          >
                            {open ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}
                          </button>
                          <span className="font-semibold text-[var(--sea-ink)]">{c.refDes}</span>
                        </span>
                      </td>
                      <td className="px-3 py-2 font-mono text-xs text-[var(--sea-ink-soft)]">
                        {c.partNumber ?? '—'}
                      </td>
                      <td className="px-3 py-2">
                        {c.supplierRefs?.digikey?.partNumber ? (
                          <a
                            href={
                              c.supplierRefs.digikey.productUrl ??
                              digiKeyProductSearchUrl(c.supplierRefs.digikey.partNumber)
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-[var(--lagoon-deep)] hover:underline"
                            title={c.supplierRefs.digikey.partNumber}
                          >
                            <ExternalLink className="size-3.5 shrink-0 opacity-80" aria-hidden />
                            <span className="sr-only">Open on DigiKey</span>
                          </a>
                        ) : (
                          <span className="text-[var(--sea-ink-soft)]">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2">{formatKindLabel(c.kind)}</td>
                      <td className="px-3 py-2">{c.nominalDisplay ?? '—'}</td>
                      <td className="px-3 py-2 font-mono text-xs tabular-nums text-[var(--sea-ink)]">
                        {formatCatalogCapacitancePicofarads(c.capacitancePicofarads)}
                      </td>
                      <td className="px-3 py-2 font-mono text-xs text-[var(--sea-ink)]">
                        {c.voltageRating?.trim() ? c.voltageRating : '—'}
                      </td>
                      <td className="px-3 py-2">
                        {c.tolerancePercentMillis != null
                          ? `${(c.tolerancePercentMillis / 100).toFixed(2)}%`
                          : '—'}
                      </td>
                      <td
                        className="cursor-default align-top py-2 pl-2 pr-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {measurementMode ? (
                          <>
                            <PlacementCapacitanceLog
                              placementId={c.id}
                              sessionId={sessionId}
                              variant="inline"
                            />
                            {capEsr.cap ? (
                              <p
                                className="mt-1 max-w-[11rem] text-[10px] leading-tight text-[var(--sea-ink-soft)]"
                                title={`Last Measurement · ${new Date(capEsr.cap.createdAt).toLocaleString()}`}
                              >
                                Last Measurement:{' '}
                                <span className="inline-flex items-center gap-1.5 font-medium tabular-nums text-[var(--sea-ink)]">
                                  <LastMeasuredCapDisplay
                                    storedValue={capEsr.cap.value}
                                    indicator={capEsr.cap.indicator}
                                    measurementId={capEsr.cap.measurementId}
                                  />
                                </span>
                              </p>
                            ) : null}
                          </>
                        ) : capEsr.cap ? (
                          <p
                            className="flex max-w-[11rem] items-center gap-2 text-sm tabular-nums text-[var(--sea-ink)]"
                            title={`Last Measurement · ${new Date(capEsr.cap.createdAt).toLocaleString()}`}
                          >
                            <LastMeasuredCapDisplay
                              storedValue={capEsr.cap.value}
                              indicator={capEsr.cap.indicator}
                              measurementId={capEsr.cap.measurementId}
                            />
                          </p>
                        ) : (
                          <span className="text-[var(--sea-ink-soft)]">—</span>
                        )}
                      </td>
                      <td
                        className="cursor-default align-top py-2 pl-1 pr-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {showEsr ? (
                          measurementMode ? (
                            <>
                              <PlacementEsrLog
                                placementId={c.id}
                                esrLimitMicroohms={c.esrLimitMicroohms}
                                sessionId={sessionId}
                                variant="inline"
                                catalogPart={{
                                  esrLimitMicroohms: c.esrLimitMicroohms,
                                  capacitancePicofarads: c.capacitancePicofarads,
                                  voltageRating: c.voltageRating,
                                  nominalDisplay: c.nominalDisplay,
                                }}
                              />
                              {capEsr.esr ? (
                                <p
                                  className="mt-1 max-w-[11rem] text-[10px] leading-tight text-[var(--sea-ink-soft)]"
                                  title={`Last Measurement · ${new Date(capEsr.esr.createdAt).toLocaleString()}`}
                                >
                                  Last Measurement:{' '}
                                  <span className="font-medium text-[var(--sea-ink)]">
                                    <LastMeasuredEsrDisplay
                                      storedValue={capEsr.esr.value}
                                      indicator={capEsr.esr.indicator}
                                      measurementId={capEsr.esr.measurementId}
                                      catalogPart={{
                                        esrLimitMicroohms: c.esrLimitMicroohms,
                                        capacitancePicofarads: c.capacitancePicofarads,
                                        voltageRating: c.voltageRating,
                                        nominalDisplay: c.nominalDisplay,
                                      }}
                                    />
                                  </span>
                                </p>
                              ) : null}
                            </>
                          ) : capEsr.esr ? (
                            <p
                              className="max-w-[14rem] text-sm text-[var(--sea-ink)]"
                              title={`Last Measurement · ${new Date(capEsr.esr.createdAt).toLocaleString()}`}
                            >
                              <LastMeasuredEsrDisplay
                                storedValue={capEsr.esr.value}
                                indicator={capEsr.esr.indicator}
                                measurementId={capEsr.esr.measurementId}
                                catalogPart={{
                                  esrLimitMicroohms: c.esrLimitMicroohms,
                                  capacitancePicofarads: c.capacitancePicofarads,
                                  voltageRating: c.voltageRating,
                                  nominalDisplay: c.nominalDisplay,
                                }}
                              />
                            </p>
                          ) : (
                            <span className="text-[var(--sea-ink-soft)]">—</span>
                          )
                        ) : (
                          <span className="text-[var(--sea-ink-soft)]">—</span>
                        )}
                      </td>
                    </tr>
                    {open ? (
                      <tr className="border-b border-[var(--line)] last:border-0">
                        <td colSpan={11} className="bg-[var(--chip-bg)]/25 px-0 py-0">
                          <div className="border-t border-[var(--line)] px-4 py-5">
                            <div className="grid gap-8 md:grid-cols-2 md:items-start">
                              <div>
                                <h2 className="text-lg font-semibold text-[var(--sea-ink)]">
                                  <span className="font-mono">{c.refDes}</span>
                                  <span className="ml-2 font-sans text-sm font-normal text-[var(--sea-ink-soft)]">
                                    {formatKindLabel(c.kind)}
                                  </span>
                                </h2>
                                {c.partNumber ? (
                                  <p className="mt-2 font-mono text-sm text-[var(--sea-ink)]">
                                    Sony Part No. {c.partNumber}
                                  </p>
                                ) : null}
                                <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                                  <div>
                                    <dt className="text-[var(--sea-ink-soft)]">Nominal</dt>
                                    <dd className="font-medium text-[var(--sea-ink)]">{c.nominalDisplay ?? '—'}</dd>
                                  </div>
                                  <div>
                                    <dt className="text-[var(--sea-ink-soft)]">Capacitance (catalog)</dt>
                                    <dd className="font-mono font-medium tabular-nums text-[var(--sea-ink)]">
                                      {formatCatalogCapacitancePicofarads(c.capacitancePicofarads)}
                                    </dd>
                                  </div>
                                  <div>
                                    <dt className="text-[var(--sea-ink-soft)]">Tolerance</dt>
                                    <dd className="font-medium text-[var(--sea-ink)]">
                                      {c.tolerancePercentMillis != null
                                        ? `±${(c.tolerancePercentMillis / 100).toFixed(2)}%`
                                        : '—'}
                                    </dd>
                                  </div>
                                  <div>
                                    <dt className="text-[var(--sea-ink-soft)]">Voltage</dt>
                                    <dd className="font-mono font-medium text-[var(--sea-ink)]">{c.voltageRating ?? '—'}</dd>
                                  </div>
                                  <div>
                                    <dt className="text-[var(--sea-ink-soft)]">ESR limit</dt>
                                    <dd className="font-medium text-[var(--sea-ink)]">
                                      {c.esrLimitMicroohms != null ? formatMicroohmsAsOhm(c.esrLimitMicroohms) : '—'}
                                    </dd>
                                  </div>
                                  <div className="sm:col-span-2">
                                    <dt className="text-[var(--sea-ink-soft)]">Applicability</dt>
                                    <dd className="font-medium text-[var(--sea-ink)]">{c.applicability}</dd>
                                  </div>
                                </dl>
                                {c.supplierRefs?.digikey?.partNumber ? (
                                  <p className="mt-4 text-sm">
                                    <a
                                      href={
                                        c.supplierRefs.digikey.productUrl ??
                                        digiKeyProductSearchUrl(c.supplierRefs.digikey.partNumber)
                                      }
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={(e) => e.stopPropagation()}
                                      className="inline-flex items-center gap-1.5 text-[var(--lagoon-deep)] underline-offset-2 hover:underline"
                                    >
                                      <ExternalLink className="size-4 shrink-0 opacity-80" aria-hidden />
                                      DigiKey ({c.supplierRefs.digikey.partNumber})
                                    </a>
                                    {c.supplierRefs.matchMeta?.note ? (
                                      <span className="mt-1 block text-xs text-[var(--sea-ink-soft)]">
                                        {c.supplierRefs.matchMeta.source === 'digikey_api'
                                          ? 'Matched via API'
                                          : 'Curated'}
                                        {c.supplierRefs.needsReview ? ' · review suggested' : null}
                                      </span>
                                    ) : null}
                                  </p>
                                ) : null}
                                {c.datasheetUrl ? (
                                  <p className="mt-4 text-sm">
                                    <a
                                      href={c.datasheetUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={(e) => e.stopPropagation()}
                                      className="text-[var(--lagoon-deep)] underline-offset-2 hover:underline"
                                    >
                                      Datasheet
                                    </a>
                                  </p>
                                ) : null}
                                {c.notes ? (
                                  <p className="mt-3 text-sm text-[var(--sea-ink-soft)]">{c.notes}</p>
                                ) : null}
                                {last ? (
                                  <div className="mt-4 rounded-lg border border-[var(--line)] bg-[var(--chip-bg)]/80 px-3 py-2 text-sm">
                                    <p className="font-medium text-[var(--sea-ink)]">Your last log</p>
                                    <p className="mt-1 text-[var(--sea-ink-soft)]">
                                      {formatLastMeasurement(last)}
                                    </p>
                                    <p className="mt-0.5 text-xs text-[var(--sea-ink-soft)]">
                                      {new Date(last.createdAt).toLocaleString()}
                                    </p>
                                  </div>
                                ) : null}
                                <p className="mt-4 text-xs text-[var(--sea-ink-soft)]">
                                  <Link
                                    to="/components/$componentId"
                                    params={{ componentId: c.id }}
                                    search={componentLinkSearch}
                                    onClick={(e) => e.stopPropagation()}
                                    className="text-[var(--lagoon-deep)] hover:underline"
                                  >
                                    Open this placement on its own page
                                  </Link>
                                </p>
                              </div>
                              <div className="flex flex-col gap-4">
                                <PlacementCapacitanceLog placementId={c.id} sessionId={sessionId} />
                                {placementSupportsEsr(c.kind, c.esrLimitMicroohms) ? (
                                  <PlacementEsrLog
                                    placementId={c.id}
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
                          </div>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
          </div>
        </div>
      )}
    </>
  )

  return (
    <div className="page-wrap-wide px-4 pb-3 pt-4 sm:px-6 xl:px-8">
      <nav className="mb-2 text-sm leading-tight text-[var(--sea-ink-soft)]">{breadcrumb}</nav>
      {userMonitorId != null && userMonitorId !== '' ? (
        <ActiveSessionBanner
          userMonitorId={userMonitorId}
          sessionId={sessionId}
          stayOnBoardId={boardId}
        />
      ) : null}
      {boardPending && board == null ? (
        <p className="mb-2 text-sm text-[var(--sea-ink-soft)]">Loading board…</p>
      ) : board ? (
        diagramBundle == null ? (
          <div className="mb-3 space-y-1">
            <p className="text-base font-semibold text-[var(--sea-ink)]">
              <span className="font-mono text-sm font-normal text-[var(--sea-ink-soft)]">{board.code}</span>
              <span className="mx-2 text-[var(--sea-ink-soft)]">·</span>
              {board.name}
            </p>
            {board.description ? (
              <p className="text-sm text-[var(--sea-ink-soft)]">{board.description}</p>
            ) : null}
            {board.twentyFourInchOnly ? (
              <p className="text-xs text-[var(--sea-ink-soft)]">Applies to 24″ models only.</p>
            ) : null}
          </div>
        ) : board.description || board.twentyFourInchOnly ? (
          <p className="mb-2 max-w-4xl text-xs leading-snug text-[var(--sea-ink-soft)]">
            {board.description}
            {board.description && board.twentyFourInchOnly ? ' · ' : null}
            {board.twentyFourInchOnly ? '24″ models only.' : null}
          </p>
        ) : null
      ) : (
        <p className="mb-2 text-sm text-[var(--sea-ink-soft)]">Board not found in catalog.</p>
      )}
      {diagramBundle != null ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start lg:gap-6">
          <div className="order-2 min-w-0 lg:order-1">{partsTableBlock}</div>
          <div className="order-1 min-w-0 w-full lg:sticky lg:top-4 lg:order-2 lg:self-start">
            <BoardDiagramPanel bundle={diagramBundle} selectedRefDes={highlightedRefDes} />
          </div>
        </div>
      ) : (
        partsTableBlock
      )}
    </div>
  )
}
