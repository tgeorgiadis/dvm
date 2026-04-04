export type HealthStatus = 'ok' | 'replace_recommended' | 'uncertain'

export type HealthResult = {
  status: HealthStatus
  reasons: string[]
}

/** tolerancePercent: e.g. 20 for ±20% */
export function evaluateCapacitance(args: {
  nominalPicofarads: number
  measuredPicofarads: number
  tolerancePercent: number
}): HealthResult {
  const { nominalPicofarads, measuredPicofarads, tolerancePercent } = args
  const reasons: string[] = []
  if (nominalPicofarads <= 0 || !Number.isFinite(measuredPicofarads)) {
    return { status: 'uncertain', reasons: ['Invalid nominal or measured value.'] }
  }
  const low = nominalPicofarads * (1 - tolerancePercent / 100)
  const high = nominalPicofarads * (1 + tolerancePercent / 100)
  if (measuredPicofarads < low) {
    reasons.push(
      `Measured capacitance is below ${tolerancePercent}% low bound (~${Math.round(low)} pF vs nominal ${Math.round(nominalPicofarads)} pF).`,
    )
    return { status: 'replace_recommended', reasons }
  }
  if (measuredPicofarads > high) {
    reasons.push(
      `Measured capacitance is above ${tolerancePercent}% high bound. Verify parallel paths or wrong part.`,
    )
    return { status: 'uncertain', reasons }
  }
  reasons.push('Within stated capacitance tolerance (heuristic).')
  return { status: 'ok', reasons }
}

function formatOhmFromMicroohms(u: number): string {
  const o = u / 1_000_000
  if (!Number.isFinite(o)) return '—'
  const s = o >= 10 ? o.toFixed(2) : o >= 1 ? o.toFixed(3) : o.toFixed(4)
  return `${parseFloat(s)} Ω`
}

export function evaluateEsr(args: {
  limitMicroohms: number
  measuredMicroohms: number
}): HealthResult {
  const reasons: string[] = []
  if (args.limitMicroohms <= 0) {
    return { status: 'uncertain', reasons: ['No ESR limit configured for this part.'] }
  }
  if (args.measuredMicroohms > args.limitMicroohms) {
    const ratio = args.measuredMicroohms / args.limitMicroohms
    reasons.push(
      `Measured ${formatOhmFromMicroohms(args.measuredMicroohms)} is above the reference max ${formatOhmFromMicroohms(args.limitMicroohms)} (~${ratio.toFixed(1)}× higher). For electrolytics, ESR well above this family reference usually means a worn or bad part (lower ESR is better).`,
    )
    return { status: 'replace_recommended', reasons }
  }
  reasons.push(
    `Measured ${formatOhmFromMicroohms(args.measuredMicroohms)} is at or below the reference max ${formatOhmFromMicroohms(args.limitMicroohms)} (lower is better).`,
  )
  return { status: 'ok', reasons }
}
