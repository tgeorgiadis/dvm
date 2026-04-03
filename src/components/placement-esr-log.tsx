import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useCRPC } from '@/lib/convex/crpc'

const healthTone = (status: string) =>
  status === 'replace_recommended'
    ? 'text-red-700 dark:text-red-200'
    : status === 'ok'
      ? 'text-emerald-700 dark:text-emerald-200'
      : 'text-amber-800 dark:text-amber-100'

type Props = {
  placementId: string
  esrLimitMicroohms: number | null
  sessionId?: string
  variant?: 'panel' | 'inline'
}

export function PlacementEsrLog({ placementId, esrLimitMicroohms, sessionId, variant = 'panel' }: Props) {
  const crpc = useCRPC()
  const qc = useQueryClient()
  const [mOhm, setMOhm] = useState('')

  const addMeas = useMutation({
    ...crpc.measurements.addMeasurement.mutationOptions(),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['convexQuery', 'catalog:myLatestMeasurementByComponent'] })
    },
  })

  const parsed = mOhm.trim() === '' ? null : Number.parseFloat(mOhm.replace(',', '.'))
  const microOhms =
    parsed != null && Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 1000) : null

  const { data: health } = useQuery({
    ...crpc.catalog.evaluateMeasurement.queryOptions({
      placementId,
      value: { type: 'esr' as const, microOhms: microOhms ?? 0 },
    }),
    enabled: microOhms != null && microOhms > 0,
  })

  const limitDisplay =
    esrLimitMicroohms != null ? `${(esrLimitMicroohms / 1000).toFixed(2)} mΩ` : null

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
            placeholder="mΩ"
            value={mOhm}
            onChange={(e) => setMOhm(e.target.value)}
            aria-label="ESR in milliohms"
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
        {limitDisplay ? (
          <p className="mt-0.5 text-[10px] text-[var(--sea-ink-soft)]" title="Catalog max ESR">
            Max {limitDisplay}
          </p>
        ) : null}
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
      <h2 className="text-base font-semibold text-[var(--sea-ink)]">Log ESR (mΩ)</h2>
      <p className="mt-1 text-xs text-[var(--sea-ink-soft)]">
        Enter equivalent series resistance in milliohms (many meters show mΩ). Saving requires sign-in.
        {sessionId ? ' Readings attach to your active session.' : ' No active session — readings are still stored on this placement.'}
      </p>
      {limitDisplay ? (
        <p className="mt-2 text-xs font-medium text-[var(--sea-ink)]">Catalog max ESR: {limitDisplay}</p>
      ) : (
        <p className="mt-2 text-xs text-[var(--sea-ink-soft)]">
          No max ESR in catalog for this part; you can still save a reading. The preview will stay uncertain
          until a limit is added to the part record.
        </p>
      )}
      <input
        type="text"
        inputMode="decimal"
        placeholder="e.g. 120"
        value={mOhm}
        onChange={(e) => setMOhm(e.target.value)}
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
