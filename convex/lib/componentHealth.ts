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

export function evaluateEsr(args: {
  limitMicroohms: number
  measuredMicroohms: number
}): HealthResult {
  const reasons: string[] = []
  if (args.limitMicroohms <= 0) {
    return { status: 'uncertain', reasons: ['No ESR limit configured for this part.'] }
  }
  if (args.measuredMicroohms > args.limitMicroohms) {
    reasons.push('ESR exceeds configured limit.')
    return { status: 'replace_recommended', reasons }
  }
  reasons.push('ESR at or below limit (heuristic).')
  return { status: 'ok', reasons }
}
