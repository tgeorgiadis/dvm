/**
 * Match DigiKey KeywordSearch hits to our catalog row (µF/V/mounting).
 * DigiKey exposes structured fields in `Parameters[]` on each product.
 */

export type CatalogPartForMatch = {
  kind: string
  nominalDisplay: string | null
  capacitancePicofarads: number | null
  voltageRating: string | null
  tolerancePercentMillis: number | null
}

export type MountingHint = 'smd' | 'through_hole' | 'any'

/** Infer from Sony §9 text (CHIP / SMD / radial / etc.). */
export function catalogMountingHint(nominalDisplay: string | null): MountingHint {
  const s = (nominalDisplay ?? '').toUpperCase()
  if (
    s.includes('CHIP') ||
    s.includes('SMD') ||
    s.includes('S.M.') ||
    s.includes('SURFACE MOUNT') ||
    s.includes('SMT')
  ) {
    return 'smd'
  }
  if (
    s.includes('RADIAL') ||
    s.includes('AXIAL') ||
    s.includes('LEAD') ||
    s.includes('THROUGH') ||
    s.includes('CAN ') ||
    (s.includes('ELECT') && s.includes('RADIAL'))
  ) {
    return 'through_hole'
  }
  return 'any'
}

function getParameters(raw: unknown): Array<{ ParameterText?: string; ValueText?: string }> {
  if (raw == null || typeof raw !== 'object') return []
  const p = (raw as Record<string, unknown>).Parameters
  if (!Array.isArray(p)) return []
  return p as Array<{ ParameterText?: string; ValueText?: string }>
}

function findExactParameterValue(
  parameters: Array<{ ParameterText?: string; ValueText?: string }>,
  exactName: string,
): string | null {
  const want = exactName.trim().toLowerCase()
  for (const param of parameters) {
    if ((param.ParameterText ?? '').trim().toLowerCase() === want) {
      const v = param.ValueText
      if (v != null && String(v).trim().length > 0) return String(v).trim()
    }
  }
  return null
}

function findParameterValue(
  parameters: Array<{ ParameterText?: string; ValueText?: string }>,
  needles: string[],
): string | null {
  for (const param of parameters) {
    const pt = (param.ParameterText ?? '').toLowerCase()
    for (const n of needles) {
      if (pt.includes(n.toLowerCase())) {
        const v = param.ValueText
        if (v != null && String(v).trim().length > 0) return String(v).trim()
      }
    }
  }
  return null
}

/** Parse "100 µF", "10 uF", "0.1µF" → microfarads. */
export function parseMicrofaradsFromCapacitanceText(s: string): number | null {
  const t = s.replace(/\u00b5/g, 'µ').trim()
  const m = t.match(/([\d.]+)\s*[µu]?\s*F/i)
  if (!m) return null
  const n = parseFloat(m[1])
  return Number.isNaN(n) ? null : n
}

export function picofaradsFromMicrofarads(uf: number): number {
  return Math.round(uf * 1_000_000)
}

/** Parse "25 V", "6.3 V" → volts. */
export function parseVoltsFromVoltageText(s: string): number | null {
  const m = s.match(/([\d.]+)\s*V/i)
  if (!m) return null
  const n = parseFloat(m[1])
  return Number.isNaN(n) ? null : n
}

/** Catalog `voltageRating` e.g. "25V", "6.3V". */
export function parseCatalogVoltageVolts(voltageRating: string | null): number | null {
  if (voltageRating == null || voltageRating.trim() === '') return null
  return parseVoltsFromVoltageText(voltageRating)
}

export function capacitancePicofaradsFromDigiKeyRaw(raw: unknown): number | null {
  const params = getParameters(raw)
  const capText =
    findExactParameterValue(params, 'Capacitance') ?? findParameterValue(params, ['capacitance'])
  if (capText == null) return null
  const uf = parseMicrofaradsFromCapacitanceText(capText)
  if (uf == null) return null
  return picofaradsFromMicrofarads(uf)
}

export function voltageVoltsFromDigiKeyRaw(raw: unknown): number | null {
  const params = getParameters(raw)
  const vText =
    findExactParameterValue(params, 'Voltage - Rated') ??
    findParameterValue(params, ['voltage - rated', 'voltage rated'])
  if (vText == null) return null
  return parseVoltsFromVoltageText(vText)
}

/** Surface mount vs through-hole from Parameters + description fallback. */
export function mountingFamilyFromDigiKeyRaw(raw: unknown): 'smd' | 'through_hole' | 'unknown' {
  const params = getParameters(raw)
  const mount = findParameterValue(params, ['mounting type', 'mounting'])
  if (mount != null) {
    const m = mount.toLowerCase()
    if (m.includes('surface') || m.includes('smd') || m.includes('smt')) return 'smd'
    if (m.includes('through') || m.includes('hole')) return 'through_hole'
  }
  const pkg = findParameterValue(params, ['package / case', 'package'])
  if (pkg != null) {
    const p = pkg.toLowerCase()
    if (p.includes('smd') || p.includes('smt') || p.includes('can - smd') || p.includes('radial, can - smd'))
      return 'smd'
  }
  if (raw != null && typeof raw === 'object') {
    const o = raw as Record<string, unknown>
    const desc = o.Description
    if (desc != null && typeof desc === 'object') {
      const d = String(
        (desc as Record<string, unknown>).DetailedDescription ??
          (desc as Record<string, unknown>).ProductDescription ??
          '',
      ).toLowerCase()
      if (d.includes('can - smd') || d.includes('surface mount') || d.includes(' smd')) return 'smd'
      if (d.includes('through hole') || d.includes('through-hole')) return 'through_hole'
    }
    const pd = typeof o.ProductDescription === 'string' ? o.ProductDescription.toLowerCase() : ''
    if (pd.includes('can - smd')) return 'smd'
  }
  return 'unknown'
}

function toleranceFraction(tolerancePercentMillis: number | null): number {
  if (tolerancePercentMillis == null || tolerancePercentMillis <= 0) return 0.2
  return tolerancePercentMillis / 10_000
}

/** True if DK capacitance is within catalog tolerance of nominal pf. */
export function capacitanceMatchesCatalog(
  nominalPf: number,
  dkPf: number | null,
  tolerancePercentMillis: number | null,
): boolean {
  if (dkPf == null) return false
  const tol = toleranceFraction(tolerancePercentMillis)
  const low = nominalPf * (1 - tol)
  const high = nominalPf * (1 + tol)
  return dkPf >= low && dkPf <= high
}

/** Rated voltage: replacement should be ≥ catalog (same or higher series voltage). */
export function voltageMeetsCatalog(catalogVolts: number | null, dkVolts: number | null): boolean {
  if (catalogVolts == null || catalogVolts <= 0) return true
  if (dkVolts == null) return false
  return dkVolts + 0.001 >= catalogVolts
}

export function mountingMatchesHint(hint: MountingHint, dk: 'smd' | 'through_hole' | 'unknown'): boolean {
  if (hint === 'any') return true
  if (dk === 'unknown') return true
  return hint === dk
}

export type FilterResult = {
  /** Subset passing filters (may equal `products` if no catalog constraints). */
  filtered: unknown[]
  /** Used full list because filters removed everything. */
  usedFallback: boolean
  /** Why fallback happened (for matchMeta). */
  fallbackReason: string | null
  /** Human should verify part (relaxed rules or no param match). */
  reviewSuggested: boolean
}

/**
 * For electrolytics with known nominal pf: keep only hits whose DigiKey Parameters
 * match capacitance (within tolerance) and meet voltage; optionally mounting.
 */
export function filterDigiKeyProductsByCatalog(
  products: unknown[],
  catalog: CatalogPartForMatch,
): FilterResult {
  if (catalog.kind !== 'electrolytic' || catalog.capacitancePicofarads == null) {
    return {
      filtered: products,
      usedFallback: false,
      fallbackReason: null,
      reviewSuggested: false,
    }
  }
  const nominalPf = catalog.capacitancePicofarads
  const catalogV = parseCatalogVoltageVolts(catalog.voltageRating)
  const mountHint = catalogMountingHint(catalog.nominalDisplay)

  const strict = products.filter((raw) => {
    const dkPf = capacitancePicofaradsFromDigiKeyRaw(raw)
    const dkV = voltageVoltsFromDigiKeyRaw(raw)
    const capOk = capacitanceMatchesCatalog(nominalPf, dkPf, catalog.tolerancePercentMillis)
    const vOk = voltageMeetsCatalog(catalogV, dkV)
    const mOk = mountingMatchesHint(mountHint, mountingFamilyFromDigiKeyRaw(raw))
    return capOk && vOk && mOk
  })
  if (strict.length > 0) {
    return {
      filtered: strict,
      usedFallback: false,
      fallbackReason: null,
      reviewSuggested: false,
    }
  }

  const noMount = products.filter((raw) => {
    const dkPf = capacitancePicofaradsFromDigiKeyRaw(raw)
    const dkV = voltageVoltsFromDigiKeyRaw(raw)
    return (
      capacitanceMatchesCatalog(nominalPf, dkPf, catalog.tolerancePercentMillis) &&
      voltageMeetsCatalog(catalogV, dkV)
    )
  })
  if (noMount.length > 0) {
    return {
      filtered: noMount,
      usedFallback: false,
      fallbackReason: 'mounting_hint_relaxed',
      reviewSuggested: true,
    }
  }

  const capOnly = products.filter((raw) => {
    const dkPf = capacitancePicofaradsFromDigiKeyRaw(raw)
    return capacitanceMatchesCatalog(nominalPf, dkPf, catalog.tolerancePercentMillis)
  })
  if (capOnly.length > 0) {
    return {
      filtered: capOnly,
      usedFallback: false,
      fallbackReason: 'voltage_relaxed',
      reviewSuggested: true,
    }
  }

  return {
    filtered: products,
    usedFallback: true,
    fallbackReason: 'no_param_match_used_keyword_order',
    reviewSuggested: true,
  }
}
