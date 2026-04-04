/**
 * Heuristic health indicators for last measured capacitance / ESR.
 * Used by `myLatestMeasurementByComponent` so clients only render state.
 */

import { resolveEsrLimitsForPart } from './esr70Lookup'

export type MeasureIndicatorKind = 'ok' | 'warn' | 'replace'

export type MeasureIndicatorMeta = {
  kind: MeasureIndicatorKind
  title: string
  /** Longer copy for table subtext (e.g. ESR70 recommendation). */
  referenceLine?: string
}

export function picofaradsFromStoredValue(value: unknown): number | null {
  if (value == null) return null
  let obj: unknown = value
  if (typeof value === 'string') {
    try {
      obj = JSON.parse(value) as unknown
    } catch {
      return null
    }
  }
  if (typeof obj !== 'object' || obj === null) return null
  const rec = obj as Record<string, unknown>
  if (!Object.prototype.hasOwnProperty.call(rec, 'picofarads')) return null
  const raw = rec.picofarads
  if (raw == null) return null
  const pf = typeof raw === 'bigint' ? Number(raw) : Number(raw)
  return Number.isFinite(pf) ? pf : null
}

export function microOhmsFromStoredValue(value: unknown): number | null {
  if (value == null) return null
  let obj: unknown = value
  if (typeof value === 'string') {
    try {
      obj = JSON.parse(value) as unknown
    } catch {
      return null
    }
  }
  if (typeof obj !== 'object' || obj === null) return null
  const rec = obj as Record<string, unknown>
  if (!Object.prototype.hasOwnProperty.call(rec, 'microOhms')) return null
  const raw = rec.microOhms
  if (raw == null) return null
  const u = typeof raw === 'bigint' ? Number(raw) : Number(raw)
  return Number.isFinite(u) ? u : null
}

/**
 * ±tolerancePercent around nominal (e.g. 20 → 80%–120% of nominal).
 * - Replace: outside [low, high]
 * - Warn: inside band but within the lower/upper 5% of that half-band (near the printed min/max)
 * - Ok: comfortably inside
 */
export function capacitanceIndicatorMeta(
  nominalPicofarads: number | null | undefined,
  tolerancePercentMillis: number | null | undefined,
  measuredPicofarads: number,
): MeasureIndicatorMeta | null {
  if (nominalPicofarads == null || nominalPicofarads <= 0 || tolerancePercentMillis == null) {
    return null
  }
  if (!Number.isFinite(measuredPicofarads)) return null
  const tol = tolerancePercentMillis / 100
  const nominal = nominalPicofarads
  const low = nominal * (1 - tol / 100)
  const high = nominal * (1 + tol / 100)
  const m = measuredPicofarads
  if (m < low) {
    return {
      kind: 'replace',
      title: `Below −${tol.toFixed(2)}% bound (~${formatPf(low)} vs nominal ~${formatPf(nominal)}). Consider replacement.`,
    }
  }
  if (m > high) {
    return {
      kind: 'replace',
      title: `Above +${tol.toFixed(2)}% bound. Verify reading or parallel paths; may need replacement.`,
    }
  }
  const warnLowEnd = low + 0.05 * (nominal - low)
  const warnHighStart = high - 0.05 * (high - nominal)
  if (m <= warnLowEnd) {
    return {
      kind: 'warn',
      title: `Within tolerance but near the low end (bottom 5% of the lower half-band).`,
    }
  }
  if (m >= warnHighStart) {
    return {
      kind: 'warn',
      title: `Within tolerance but near the high end (top 5% of the upper half-band).`,
    }
  }
  return {
    kind: 'ok',
    title: `Within capacitance tolerance (heuristic).`,
  }
}

function formatPf(pf: number): string {
  if (pf >= 1_000_000) return `${(pf / 1_000_000).toFixed(2)} µF`
  if (pf >= 1_000) return `${(pf / 1_000).toFixed(2)} nF`
  return `${Math.round(pf)} pF`
}

function formatOhmFromMicroohms(u: number): string {
  const o = u / 1_000_000
  if (!Number.isFinite(o)) return '—'
  const s = o >= 10 ? o.toFixed(2) : o >= 1 ? o.toFixed(3) : o.toFixed(4)
  return `${parseFloat(s)} Ω`
}

/** ESR: replace above effective limit (ESR70 chart and/or catalog); warn near limit; ok otherwise. */
export function esrIndicatorMeta(args: {
  esrLimitMicroohms: number | null | undefined
  capacitancePicofarads: number | null | undefined
  voltageRating: string | null | undefined
  nominalDisplay?: string | null | undefined
  measuredMicroohms: number
}): MeasureIndicatorMeta | null {
  if (!Number.isFinite(args.measuredMicroohms)) return null

  const resolved = resolveEsrLimitsForPart({
    capacitancePicofarads: args.capacitancePicofarads,
    voltageRating: args.voltageRating,
    esrLimitMicroohms: args.esrLimitMicroohms,
    nominalDisplay: args.nominalDisplay,
  })
  const limit = resolved.effectiveLimitMicroohms
  if (limit == null || limit <= 0) return null

  const referenceLine = resolved.referenceLine ?? undefined
  const hasChart = resolved.chartMaxMicroohms != null

  const limitHint = hasChart
    ? `ESR70 / catalog ref. ≤ ${formatOhmFromMicroohms(limit)}`
    : `Catalog ref. ≤ ${formatOhmFromMicroohms(limit)}`

  if (args.measuredMicroohms > limit) {
    return {
      kind: 'replace',
      title: `ESR above ${limitHint} — consider replacement.`,
      referenceLine,
    }
  }
  if (args.measuredMicroohms > limit * 0.95) {
    return {
      kind: 'warn',
      title: `ESR within 5% of ${limitHint} — marginal.`,
      referenceLine,
    }
  }
  return {
    kind: 'ok',
    title: `ESR at or below ${limitHint} (lower is better).`,
    referenceLine,
  }
}
