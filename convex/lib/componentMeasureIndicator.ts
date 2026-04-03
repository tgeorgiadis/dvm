/**
 * Heuristic health indicators for last measured capacitance / ESR.
 * Used by `myLatestMeasurementByComponent` so clients only render state.
 */

export type MeasureIndicatorKind = 'ok' | 'warn' | 'replace'

export type MeasureIndicatorMeta = {
  kind: MeasureIndicatorKind
  title: string
}

export function picofaradsFromStoredValue(value: unknown): number | null {
  if (!value || typeof value !== 'object' || value === null || !('picofarads' in value)) return null
  const pf = Number((value as { picofarads: number }).picofarads)
  return Number.isFinite(pf) ? pf : null
}

export function microOhmsFromStoredValue(value: unknown): number | null {
  if (!value || typeof value !== 'object' || value === null || !('microOhms' in value)) return null
  const u = Number((value as { microOhms: number }).microOhms)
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

/** ESR: replace above limit; warn within top 5% of limit; ok otherwise. */
export function esrIndicatorMeta(
  esrLimitMicroohms: number | null | undefined,
  measuredMicroohms: number,
): MeasureIndicatorMeta | null {
  if (esrLimitMicroohms == null || esrLimitMicroohms <= 0) return null
  if (!Number.isFinite(measuredMicroohms)) return null
  if (measuredMicroohms > esrLimitMicroohms) {
    return {
      kind: 'replace',
      title: 'ESR above catalog limit — consider replacement.',
    }
  }
  if (measuredMicroohms > esrLimitMicroohms * 0.95) {
    return {
      kind: 'warn',
      title: 'ESR within 5% of catalog limit — marginal.',
    }
  }
  return {
    kind: 'ok',
    title: 'ESR at or below limit (heuristic).',
  }
}
