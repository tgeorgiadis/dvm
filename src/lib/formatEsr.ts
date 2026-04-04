/** Format stored µΩ as Ω for display (matches Ω-based entry in the UI). */
export function formatMicroohmsAsOhm(microohms: number): string {
  const o = microohms / 1_000_000
  if (!Number.isFinite(o)) return '—'
  const s = o >= 10 ? o.toFixed(2) : o >= 1 ? o.toFixed(3) : o.toFixed(4)
  return `${parseFloat(s)} Ω`
}
