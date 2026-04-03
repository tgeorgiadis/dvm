/** ESR logging for capacitor families where ESR is a meaningful health metric. */
export function placementSupportsEsr(kind: string, esrLimitMicroohms: number | null): boolean {
  if (esrLimitMicroohms != null) return true
  const k = kind.toLowerCase()
  return (
    k === 'electrolytic' ||
    k === 'tantalum' ||
    k === 'solid_polymer' ||
    k === 'polymer' ||
    k === 'niobium'
  )
}
