/**
 * Panasonic FR–style max ESR guidance aligned with the DigiKey ESR70 “Look-up Chart”
 * (values derived from published dissipation factors for Panasonic FR 4.7 µF–4700 µF, 6.3 V–100 V).
 *
 * Chart values are **upper bounds** (at or below is good; lower ESR is better).
 * Model: ESR_max(C, V) ≈ (4.7 µF / C) × ESR_row(4.7 µF, V), with the 4.7 µF row
 * taken from the published chart (anchor: 4.7 µF @ 10 V → 54 Ω).
 */

const VOLTAGE_VDC = [6.3, 10, 16, 25, 35, 50, 63, 100] as const

/** Max ESR (Ω) for 4.7 µF at each column voltage — from ESR70 chart row. */
const ESR_MAX_OHMS_4_7UF = [62, 54, 45, 40, 34, 28, 25, 23] as const

const MIN_UF = 4.7
const MAX_UF = 4700

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n))
}

/**
 * Coerce Convex/ORM integers (incl. bigint, numeric strings) to a finite positive number.
 * BigInts skip `Number.isFinite` in chart math and can throw when mixed with numbers.
 */
function normalizePositiveNumber(v: unknown): number | null {
  if (v == null || v === '') return null
  if (typeof v === 'bigint') {
    const n = Number(v)
    return Number.isFinite(n) && n > 0 ? n : null
  }
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) && n > 0 ? n : null
}

function linearInterp(xs: readonly number[], ys: readonly number[], x: number): number {
  if (x <= xs[0]) return ys[0]
  if (x >= xs[xs.length - 1]) return ys[ys.length - 1]
  for (let i = 0; i < xs.length - 1; i++) {
    if (x >= xs[i] && x <= xs[i + 1]) {
      const t = (x - xs[i]) / (xs[i + 1] - xs[i])
      return ys[i] + t * (ys[i + 1] - ys[i])
    }
  }
  return ys[ys.length - 1]
}

/** Max ESR (Ω) for 4.7 µF at `voltageVdc`, with V clamped to the chart’s 6.3 V–100 V span. */
function maxEsrOhms4_7uFAtVoltage(voltageVdc: number): number {
  const v = clamp(voltageVdc, VOLTAGE_VDC[0], VOLTAGE_VDC[VOLTAGE_VDC.length - 1])
  return linearInterp([...VOLTAGE_VDC], [...ESR_MAX_OHMS_4_7UF], v)
}

/**
 * Parses a rating string like "10V", "16 V", "6.3VDC" → numeric volts.
 * Also accepts a bare number like "16" when the field is voltage-only (common in BOMs).
 */
export function parseVoltageRatingVdc(rating: string | null | undefined): number | null {
  if (rating == null || typeof rating !== 'string') return null
  const trimmed = rating.trim()
  const m = trimmed.match(/(\d+(?:\.\d+)?)\s*V(?:DC)?/i)
  if (m) {
    const v = Number(m[1])
    return Number.isFinite(v) && v > 0 ? v : null
  }
  const bare = trimmed.match(/^\s*(\d+(?:\.\d+)?)\s*$/)
  if (bare) {
    const v = Number(bare[1])
    if (Number.isFinite(v) && v >= 1 && v <= 200) return v
  }
  return null
}

/**
 * Pulls µF and V from a human nominal line when structured part fields are missing
 * (e.g. `ELECT 220 µF 20% 16V` from the service manual).
 */
export function parseNominalDisplayForEsr(text: string | null | undefined): {
  capacitancePicofarads: number | null
  voltageRating: string | null
} {
  if (text == null || typeof text !== 'string') {
    return { capacitancePicofarads: null, voltageRating: null }
  }
  const s = text
  const capM = s.match(/(\d+(?:\.\d+)?)\s*[µ\u00b5\u03bcu]F\b/i)
  let capacitancePicofarads: number | null = null
  if (capM) {
    const uf = Number(capM[1])
    if (Number.isFinite(uf) && uf > 0) {
      capacitancePicofarads = Math.round(uf * 1_000_000)
    }
  }
  const vM = s.match(/(\d+(?:\.\d+)?)\s*V(?:DC)?\b/i)
  const voltageRating =
    vM != null && Number.isFinite(Number(vM[1])) && Number(vM[1]) > 0 ? `${Number(vM[1])}V` : null
  return { capacitancePicofarads, voltageRating }
}

function mergePartFieldsForEsr(args: {
  capacitancePicofarads: number | null | undefined
  voltageRating: string | null | undefined
  nominalDisplay?: string | null | undefined
}): { capacitancePicofarads: number | null; voltageRating: string | null } {
  const parsed = parseNominalDisplayForEsr(args.nominalDisplay)
  const fromStructured = normalizePositiveNumber(args.capacitancePicofarads)
  const cap = fromStructured ?? parsed.capacitancePicofarads
  const volt =
    args.voltageRating != null && String(args.voltageRating).trim() !== ''
      ? args.voltageRating
      : parsed.voltageRating
  return { capacitancePicofarads: cap, voltageRating: volt }
}

/**
 * Human-readable explanation when no ESR reference limit can be computed (chart + catalog both missing).
 */
export function explainMissingEsrReference(args: {
  capacitancePicofarads: number | null | undefined
  voltageRating: string | null | undefined
  esrLimitMicroohms: number | null | undefined
  nominalDisplay?: string | null | undefined
}): string {
  const merged = mergePartFieldsForEsr(args)
  const vdc = parseVoltageRatingVdc(merged.voltageRating)
  const capNorm = normalizePositiveNumber(merged.capacitancePicofarads)
  const cUf = capNorm != null ? capNorm / 1_000_000 : null
  const hasCatalog = normalizePositiveNumber(args.esrLimitMicroohms) != null

  const bits: string[] = []
  if (cUf != null && (cUf < MIN_UF || cUf > MAX_UF)) {
    bits.push(
      `Nominal ${cUf} µF is outside the ESR70 chart range (${MIN_UF}–${MAX_UF} µF), so the chart does not apply.`,
    )
  }
  if (vdc == null) {
    const raw = merged.voltageRating != null ? String(merged.voltageRating).trim() : ''
    if (raw !== '') {
      bits.push(`Voltage rating "${raw}" could not be parsed — use a form like 16V or 16.`)
    } else {
      bits.push('No voltage rating on file — add one (e.g. 16V) so the ESR70 chart can be used.')
    }
  }
  if (cUf == null) {
    bits.push(
      'No nominal capacitance on file — add structured µF on the part, or include µF and V in the nominal line (e.g. "220 µF 16V").',
    )
  }
  if (!hasCatalog) {
    bits.push('No catalog ESR limit on file.')
  }
  if (bits.length === 0) {
    return 'No ESR reference could be computed.'
  }
  return bits.join(' ')
}

function formatMicrofaradsForCopy(uf: number): string {
  if (!Number.isFinite(uf) || uf <= 0) return '? µF'
  const rounded = Math.round(uf * 100) / 100
  const s = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/\.?0+$/, '')
  return `${s} µF`
}

/**
 * Returns max ESR from the chart model, or `null` if nominal C is outside the documented range.
 */
export function maxEsrOhmsEsr70Chart(picofarads: number, voltageVdc: number): number | null {
  const cUf = picofarads / 1_000_000
  if (!Number.isFinite(cUf) || cUf <= 0) return null
  if (cUf < MIN_UF || cUf > MAX_UF) return null
  const v = clamp(voltageVdc, VOLTAGE_VDC[0], VOLTAGE_VDC[VOLTAGE_VDC.length - 1])
  const row4_7 = maxEsrOhms4_7uFAtVoltage(v)
  return (MIN_UF / cUf) * row4_7
}

export function maxEsrMicroohmsEsr70Chart(picofarads: number, voltageVdc: number): number | null {
  const ohm = maxEsrOhmsEsr70Chart(picofarads, voltageVdc)
  if (ohm == null) return null
  return ohm * 1_000_000
}

export function esr70ReferenceLine(args: {
  picofarads: number
  voltageVdc: number
  maxOhms: number
}): string {
  const uf = args.picofarads / 1_000_000
  return `For ${args.voltageVdc} V ${formatMicrofaradsForCopy(uf)} cap, ESR of ${args.maxOhms.toFixed(1)} Ω or lower is recommended (Panasonic FR / ESR70 chart). Lower ESR is better.`
}

export function resolveEsrLimitsForPart(args: {
  capacitancePicofarads: number | null | undefined
  voltageRating: string | null | undefined
  esrLimitMicroohms: number | null | undefined
  /** Fallback when structured C/V fields are empty (e.g. `ELECT 220 µF 20% 16V`). */
  nominalDisplay?: string | null | undefined
}): {
  chartMaxMicroohms: number | null
  catalogMaxMicroohms: number | null
  effectiveLimitMicroohms: number | null
  referenceLine: string | null
} {
  const merged = mergePartFieldsForEsr(args)
  const vdc = parseVoltageRatingVdc(merged.voltageRating)
  const capPf = normalizePositiveNumber(merged.capacitancePicofarads)
  const chartMu =
    vdc != null && capPf != null ? maxEsrMicroohmsEsr70Chart(capPf, vdc) : null
  const catalogMu = normalizePositiveNumber(args.esrLimitMicroohms)

  let effectiveLimitMicroohms: number | null = null
  if (chartMu != null && catalogMu != null) {
    effectiveLimitMicroohms = Math.min(chartMu, catalogMu)
  } else {
    effectiveLimitMicroohms = chartMu ?? catalogMu ?? null
  }

  let referenceLine: string | null = null
  if (chartMu != null && vdc != null && capPf != null) {
    referenceLine = esr70ReferenceLine({
      picofarads: capPf,
      voltageVdc: vdc,
      maxOhms: chartMu / 1_000_000,
    })
    if (catalogMu != null && catalogMu < chartMu) {
      referenceLine += ` Catalog ESR limit is stricter (${(catalogMu / 1_000_000).toFixed(2)} Ω).`
    }
  } else if (catalogMu != null && chartMu == null) {
    referenceLine = `Catalog ESR limit: ${(catalogMu / 1_000_000).toFixed(2)} Ω or lower (no ESR70 chart — add voltage rating and nominal C in range ${MIN_UF}–${MAX_UF} µF for chart).`
  }

  return {
    chartMaxMicroohms: chartMu,
    catalogMaxMicroohms: catalogMu,
    effectiveLimitMicroohms,
    referenceLine,
  }
}
