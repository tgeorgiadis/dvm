/** Extract a conservative "max operating temp" score from DigiKey-style parameter text (higher = better for our ranking). */
export function operatingTempScoreFromText(text: string): number {
  const t = text.toLowerCase()
  let best = 0
  // Range: -55°C ~ 135°C or similar
  const rangeRe = /[~～]\s*(\d{2,3})\s*°?\s*c/gi
  let m: RegExpExecArray | null
  const s = text
  while ((m = rangeRe.exec(s)) !== null) {
    const n = Number(m[1])
    if (!Number.isNaN(n) && n > best && n <= 200) best = n
  }
  // Single "155 °C" or "Operating Temperature 150°C"
  const singleRe = /(\d{2,3})\s*°?\s*c\b/gi
  while ((m = singleRe.exec(s)) !== null) {
    const n = Number(m[1])
    if (!Number.isNaN(n) && n > best && n <= 200) best = n
  }
  // Keywords
  if (t.includes('155')) best = Math.max(best, 155)
  if (t.includes('150')) best = Math.max(best, 150)
  if (t.includes('135')) best = Math.max(best, 135)
  if (t.includes('125')) best = Math.max(best, 125)
  if (t.includes('105')) best = Math.max(best, 105)
  return best
}

export function scoreDigiKeyProduct(params: {
  manufacturer?: string | undefined
  description?: string | undefined
  parameters?: Array<{ ParameterText?: string; ValueText?: string }> | undefined
}): { score: number; nichicon: boolean } {
  const man = (params.manufacturer ?? '').toLowerCase()
  const nichicon = man.includes('nichicon')
  let score = 0
  const blob = [
    params.description ?? '',
    ...(params.parameters ?? []).map((p) => `${p.ParameterText ?? ''} ${p.ValueText ?? ''}`),
  ].join(' ')
  score += operatingTempScoreFromText(blob)
  if (nichicon) score += 0.5 // tie-break toward Nichicon when temps equal
  return { score, nichicon }
}
