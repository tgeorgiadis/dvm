import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { evaluateEsr } from '../../convex/lib/componentHealth'
import { resolveEsrLimitsForPart } from '../../convex/lib/esr70Lookup'
import { useCRPC } from '@/lib/convex/crpc'
import { formatMicroohmsAsOhm } from '@/lib/formatEsr'

/** Same catalog slice as the board table — used so preview matches post-save ESR70 copy. */
export type EsrCatalogPartFields = {
  esrLimitMicroohms: number | null
  capacitancePicofarads: number | null
  voltageRating: string | null
  nominalDisplay: string | null
}

type EsrHealth = {
  status: 'ok' | 'replace_recommended' | 'uncertain'
  reasons: string[]
  esr?: {
    effectiveLimitMicroohms: number | null
    chartMaxMicroohms: number | null
    catalogMaxMicroohms: number | null
    referenceLine: string | null
  }
}

const healthTone = (status: string) =>
  status === 'replace_recommended'
    ? 'text-red-700 dark:text-red-200'
    : status === 'ok'
      ? 'text-emerald-700 dark:text-emerald-200'
      : 'text-amber-800 dark:text-amber-100'

function verdictLabel(status: EsrHealth['status']): string {
  if (status === 'replace_recommended') return 'Above reference — replace recommended'
  if (status === 'ok') return 'Within reference (lower ESR is better)'
  return 'Uncertain'
}

/** One short line for compact UI; long ESR70 copy + full reason go in `title`. */
function esrPreviewSummary(args: {
  status: EsrHealth['status']
  effectiveMicroohms: number | null | undefined
  measuredMicroohms: number
}): string {
  const { status, effectiveMicroohms, measuredMicroohms } = args
  if (effectiveMicroohms == null || effectiveMicroohms <= 0) {
    return status === 'replace_recommended' ? 'Above reference' : status === 'ok' ? 'Within reference' : 'Uncertain'
  }
  const ref = formatMicroohmsAsOhm(effectiveMicroohms)
  if (status === 'ok') {
    return `Within ref (${ref})`
  }
  if (status === 'replace_recommended') {
    const ratio = measuredMicroohms / effectiveMicroohms
    return `Above ref (${ref}) · ~${ratio.toFixed(1)}×`
  }
  return 'Uncertain'
}

type Props = {
  placementId: string
  esrLimitMicroohms: number | null
  sessionId?: string
  variant?: 'panel' | 'inline'
  /** When set, preview uses the same ESR70/catalog resolution as the board row (avoids ORM-only gaps). */
  catalogPart?: EsrCatalogPartFields | null
}

export function PlacementEsrLog({
  placementId,
  esrLimitMicroohms,
  sessionId,
  variant = 'panel',
  catalogPart,
}: Props) {
  const crpc = useCRPC()
  const qc = useQueryClient()
  const [ohmInput, setOhmInput] = useState('')

  const addMeas = useMutation({
    ...crpc.measurements.addMeasurement.mutationOptions(),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['convexQuery', 'catalog:myLatestMeasurementByComponent'] })
    },
  })

  const parsed = ohmInput.trim() === '' ? null : Number.parseFloat(ohmInput.replace(',', '.'))
  const microOhms =
    parsed != null && Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 1_000_000) : null

  const previewEnabled = microOhms != null && microOhms > 0

  const localPreview = useMemo((): EsrHealth | null => {
    if (!catalogPart || microOhms == null || microOhms <= 0) return null
    const resolved = resolveEsrLimitsForPart({
      capacitancePicofarads: catalogPart.capacitancePicofarads,
      voltageRating: catalogPart.voltageRating,
      esrLimitMicroohms: catalogPart.esrLimitMicroohms,
      nominalDisplay: catalogPart.nominalDisplay,
    })
    if (resolved.effectiveLimitMicroohms == null) return null
    const ev = evaluateEsr({
      limitMicroohms: resolved.effectiveLimitMicroohms,
      measuredMicroohms: microOhms,
    })
    return {
      status: ev.status,
      reasons: ev.reasons,
      esr: {
        effectiveLimitMicroohms: resolved.effectiveLimitMicroohms,
        chartMaxMicroohms: resolved.chartMaxMicroohms,
        catalogMaxMicroohms: resolved.catalogMaxMicroohms,
        referenceLine: resolved.referenceLine,
      },
    }
  }, [catalogPart, microOhms])

  const { data: healthRaw } = useQuery({
    ...crpc.catalog.evaluateMeasurement.queryOptions({
      placementId,
      value: { type: 'esr' as const, microOhms: microOhms ?? 0 },
    }),
    enabled: previewEnabled && localPreview == null,
  })

  const health: EsrHealth | undefined = previewEnabled ? localPreview ?? healthRaw : undefined

  const effectiveU = health?.esr?.effectiveLimitMicroohms
  const limitDisplay =
    effectiveU != null
      ? `${formatMicroohmsAsOhm(effectiveU)} (effective ref.)`
      : esrLimitMicroohms != null
        ? `${formatMicroohmsAsOhm(esrLimitMicroohms)} (catalog)`
        : null

  const refLine = health?.esr?.referenceLine
  const showVerdictBlock =
    health != null && (health.status === 'ok' || health.status === 'replace_recommended')

  if (variant === 'inline') {
    return (
      <div
        className="min-w-[7.5rem] max-w-[11rem]"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-1">
          <input
            type="text"
            inputMode="decimal"
            placeholder="Ω"
            value={ohmInput}
            onChange={(e) => setOhmInput(e.target.value)}
            aria-label="ESR in ohms"
            className="min-w-0 flex-1 rounded border border-[var(--line)] bg-[var(--chip-bg)] px-1.5 py-1 text-xs tabular-nums"
          />
          <button
            type="button"
            disabled={microOhms == null || microOhms <= 0 || addMeas.isPending}
            onClick={() => {
              if (microOhms == null || microOhms <= 0) return
              addMeas.mutate({
                placementId,
                sessionId,
                measurementKind: 'esr',
                value: { type: 'esr', microOhms },
              })
            }}
            className="shrink-0 rounded bg-[var(--lagoon-deep)] px-2 py-1 text-[11px] font-semibold text-white disabled:opacity-40"
          >
            {addMeas.isPending ? '…' : 'Save'}
          </button>
        </div>
        {limitDisplay && !refLine ? (
          <p className="mt-0.5 text-[10px] text-[var(--sea-ink-soft)]" title="Panasonic FR / ESR70 chart and/or catalog">
            Max {limitDisplay}
          </p>
        ) : null}
        {refLine && !showVerdictBlock ? (
          <p className="mt-0.5 text-[10px] leading-tight text-[var(--sea-ink-soft)]">{refLine}</p>
        ) : null}
        {health ? (
          <div className="mt-0.5 space-y-0.5">
            {showVerdictBlock ? (
              <p
                className={`text-[10px] font-medium leading-tight ${healthTone(health.status)}`}
                title={
                  [refLine, health.reasons[0]].filter(Boolean).join('\n\n') ||
                  health.reasons.join(' · ')
                }
              >
                {esrPreviewSummary({
                  status: health.status,
                  effectiveMicroohms: effectiveU,
                  measuredMicroohms: microOhms ?? 0,
                })}
              </p>
            ) : health.status === 'uncertain' ? (
              <p
                className="line-clamp-4 text-[9px] leading-tight text-[var(--sea-ink-soft)]"
                title={health.reasons.join(' ')}
              >
                {refLine ?? health.reasons[0] ?? 'No ESR reference for this part yet.'}
              </p>
            ) : null}
          </div>
        ) : null}
        {addMeas.isError ? <p className="mt-0.5 text-[10px] text-red-600">Save failed</p> : null}
        {addMeas.isSuccess ? <p className="mt-0.5 text-[10px] text-emerald-700">Saved</p> : null}
      </div>
    )
  }

  return (
    <section className="max-w-md rounded-xl border border-[var(--line)] p-4">
      <h2 className="text-base font-semibold text-[var(--sea-ink)]">Log ESR (Ω)</h2>
      <p className="mt-1 text-xs text-[var(--sea-ink-soft)]">
        Enter equivalent series resistance in ohms (Ω). Saving requires sign-in.
        {sessionId ? ' Readings attach to your active session.' : ' No active session — readings are still stored on this placement.'}
      </p>
      {limitDisplay && !refLine ? (
        <p className="mt-2 text-xs font-medium text-[var(--sea-ink)]">Reference max ESR: {limitDisplay}</p>
      ) : null}
      {!limitDisplay && !refLine ? (
        <p className="mt-2 text-xs text-[var(--sea-ink-soft)]">
          No catalog ESR limit and insufficient data for the ESR70 chart (nominal µF 4.7–4700 and voltage rating).
          You can still save a reading.
        </p>
      ) : null}
      {refLine && !showVerdictBlock ? (
        <p className="mt-2 text-xs leading-snug text-[var(--sea-ink-soft)]">{refLine}</p>
      ) : null}
      <input
        type="text"
        inputMode="decimal"
        placeholder="e.g. 0.12"
        value={ohmInput}
        onChange={(e) => setOhmInput(e.target.value)}
        aria-label="ESR in ohms"
        className="mt-3 w-full rounded-lg border border-[var(--line)] bg-[var(--chip-bg)] px-3 py-2 text-sm"
      />
      {health ? (
        showVerdictBlock ? (
          <div
            className={`mt-4 rounded-lg p-3 text-sm ${
              health.status === 'replace_recommended'
                ? 'bg-red-50 text-red-900 dark:bg-red-950/40 dark:text-red-100'
                : health.status === 'ok'
                  ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100'
                  : 'bg-amber-50 text-amber-950 dark:bg-amber-950/40 dark:text-amber-100'
            }`}
            title={
              [refLine, health.reasons[0]].filter(Boolean).join('\n\n') || health.reasons.join('\n')
            }
          >
            <p className="font-semibold">
              {microOhms != null
                ? esrPreviewSummary({
                    status: health.status,
                    effectiveMicroohms: effectiveU,
                    measuredMicroohms: microOhms ?? 0,
                  })
                : verdictLabel(health.status)}
            </p>
          </div>
        ) : health.status === 'uncertain' ? (
          <div className="mt-4 rounded-lg border border-[var(--line)] bg-[var(--chip-bg)]/80 p-3 text-sm text-[var(--sea-ink)]">
            {!refLine ? (
              <p className="font-medium text-[var(--sea-ink)]">Can’t compare yet</p>
            ) : (
              <p className="text-[var(--sea-ink-soft)]">Reference is shown above; details:</p>
            )}
            <ul className="mt-2 list-disc pl-4 text-[var(--sea-ink-soft)]">
              {health.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>
        ) : null
      ) : null}
      <button
        type="button"
        disabled={microOhms == null || microOhms <= 0 || addMeas.isPending}
        onClick={() => {
          if (microOhms == null || microOhms <= 0) return
          addMeas.mutate({
            placementId,
            sessionId,
            measurementKind: 'esr',
            value: { type: 'esr', microOhms },
          })
        }}
        className="mt-4 w-full rounded-full bg-[var(--lagoon-deep)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
      >
        {addMeas.isPending ? 'Saving…' : 'Save ESR'}
      </button>
      {addMeas.isError ? (
        <p className="mt-2 text-xs text-red-600">Sign in required or request failed.</p>
      ) : null}
      {addMeas.isSuccess ? <p className="mt-2 text-xs text-emerald-700">Saved.</p> : null}
    </section>
  )
}
