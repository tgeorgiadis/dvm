/** Build search keywords from catalog part row (Sony BOM semantics). */
export function buildDigiKeyKeywords(part: {
  kind: string
  nominalDisplay: string | null
  capacitancePicofarads: number | null
  voltageRating: string | null
  resistanceMilliohms: number | null
  tolerancePercentMillis: number | null
}): string {
  const nd = part.nominalDisplay?.trim()
  if (nd && nd.length > 0) {
    return nd
  }
  if (part.kind === 'electrolytic' || part.kind === 'ceramic' || part.kind === 'film') {
    const cap = part.capacitancePicofarads
    const v = part.voltageRating ?? ''
    if (cap != null && cap >= 1_000_000) {
      const uf = cap / 1_000_000
      const ufStr = Number.isInteger(uf) ? String(uf) : uf.toFixed(2).replace(/\.?0+$/, '')
      return `${ufStr} µF ${v}`.trim()
    }
    if (cap != null && cap >= 1000) {
      const nf = cap / 1000
      return `${nf} nF ${v}`.trim()
    }
    if (cap != null) {
      return `${cap} pF ${v}`.trim()
    }
  }
  if (part.kind === 'resistor' && part.resistanceMilliohms != null) {
    const r = part.resistanceMilliohms
    if (r >= 1_000_000) return `${r / 1_000_000} MΩ`
    if (r >= 1000) return `${r / 1000} kΩ`
    return `${r} mΩ`
  }
  return part.kind
}

/** Prefer Nichicon in keyword for electrolytics (ManufacturerId filter is applied separately when possible). */
export function electrolyticKeywordExtras(): { appendNichicon: boolean } {
  return { appendNichicon: true }
}

export function buildElectrolyticSearchQuery(part: {
  nominalDisplay: string | null
  capacitancePicofarads: number | null
  voltageRating: string | null
}): string {
  const base = buildDigiKeyKeywords({
    kind: 'electrolytic',
    nominalDisplay: part.nominalDisplay,
    capacitancePicofarads: part.capacitancePicofarads,
    voltageRating: part.voltageRating,
    resistanceMilliohms: null,
    tolerancePercentMillis: null,
  })
  return `${base} Nichicon aluminum electrolytic`.trim()
}