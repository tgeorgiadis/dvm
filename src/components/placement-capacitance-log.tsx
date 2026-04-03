import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useCRPC } from '@/lib/convex/crpc'

const healthTone = (status: string) =>
  status === 'replace_recommended'
    ? 'text-red-700 dark:text-red-200'
    : status === 'ok'
      ? 'text-emerald-700 dark:text-emerald-200'
      : 'text-amber-800 dark:text-amber-100'

export function PlacementCapacitanceLog({
  placementId,
  sessionId,
  variant = 'panel',
}: {
  placementId: string
  /** When set, saved rows link to this measurement session (URL `?sessionId=`). */
  sessionId?: string
  /** `inline`: compact row for board table. */
  variant?: 'panel' | 'inline'
}) {
  const crpc = useCRPC()
  const qc = useQueryClient()
  const [uF, setUF] = useState('')

  const addMeas = useMutation({
    ...crpc.measurements.addMeasurement.mutationOptions(),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['convexQuery', 'catalog:myLatestMeasurementByComponent'] })
    },
  })

  const picofarads =
    uF.trim() === '' ? null : Math.round(Number.parseFloat(uF.replace(',', '.')) * 1_000_000)

  const { data: health } = useQuery({
    ...crpc.catalog.evaluateMeasurement.queryOptions({
      placementId,
      value: { type: 'capacitance' as const, picofarads: picofarads ?? 0 },
    }),
    enabled: picofarads != null && picofarads > 0 && !Number.isNaN(picofarads),
  })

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
            placeholder="µF"
            value={uF}
            onChange={(e) => setUF(e.target.value)}
            aria-label="Capacitance in microfarads"
            className="min-w-0 flex-1 rounded border border-[var(--line)] bg-[var(--chip-bg)] px-1.5 py-1 text-xs tabular-nums"
          />
          <button
            type="button"
            disabled={picofarads == null || picofarads <= 0 || addMeas.isPending}
            onClick={() => {
              if (picofarads == null || picofarads <= 0) return
              addMeas.mutate({
                placementId,
                sessionId,
                measurementKind: 'capacitance',
                value: { type: 'capacitance', picofarads },
              })
            }}
            className="shrink-0 rounded bg-[var(--lagoon-deep)] px-2 py-1 text-[11px] font-semibold text-white disabled:opacity-40"
          >
            {addMeas.isPending ? '…' : 'Save'}
          </button>
        </div>
        {health ? (
          <p
            className={`mt-0.5 line-clamp-2 text-[10px] leading-tight ${healthTone(health.status)}`}
            title={health.reasons.join(' · ')}
          >
            {health.status.replace('_', ' ')}
          </p>
        ) : null}
        {addMeas.isError ? <p className="mt-0.5 text-[10px] text-red-600">Save failed</p> : null}
        {addMeas.isSuccess ? <p className="mt-0.5 text-[10px] text-emerald-700">Saved</p> : null}
      </div>
    )
  }

  return (
    <section className="max-w-md rounded-xl border border-[var(--line)] p-4">
      <h2 className="text-base font-semibold text-[var(--sea-ink)]">Log capacitance (µF)</h2>
      <p className="mt-1 text-xs text-[var(--sea-ink-soft)]">
        Heuristic preview updates when µF is valid. Saving requires sign-in.
        {sessionId ? ' Readings attach to your active session.' : ' No active session — readings are still stored on this placement.'}
      </p>
      <input
        type="text"
        inputMode="decimal"
        placeholder="e.g. 42.5"
        value={uF}
        onChange={(e) => setUF(e.target.value)}
        className="mt-3 w-full rounded-lg border border-[var(--line)] bg-[var(--chip-bg)] px-3 py-2 text-sm"
      />
      {health ? (
        <div
          className={`mt-4 rounded-lg p-3 text-sm ${
            health.status === 'replace_recommended'
              ? 'bg-red-50 text-red-900 dark:bg-red-950/40 dark:text-red-100'
              : health.status === 'ok'
                ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100'
                : 'bg-amber-50 text-amber-950 dark:bg-amber-950/40 dark:text-amber-100'
          }`}
        >
          <strong className="capitalize">{health.status.replace('_', ' ')}</strong>
          <ul className="mt-2 list-disc pl-4">
            {health.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <button
        type="button"
        disabled={picofarads == null || picofarads <= 0 || addMeas.isPending}
        onClick={() => {
          if (picofarads == null || picofarads <= 0) return
          addMeas.mutate({
            placementId,
            sessionId,
            measurementKind: 'capacitance',
            value: { type: 'capacitance', picofarads },
          })
        }}
        className="mt-4 w-full rounded-full bg-[var(--lagoon-deep)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
      >
        {addMeas.isPending ? 'Saving…' : 'Save measurement'}
      </button>
      {addMeas.isError ? (
        <p className="mt-2 text-xs text-red-600">Sign in required or request failed.</p>
      ) : null}
      {addMeas.isSuccess ? <p className="mt-2 text-xs text-emerald-700">Saved.</p> : null}
    </section>
  )
}
