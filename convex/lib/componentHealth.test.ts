import { describe, expect, it } from 'vitest'
import { evaluateEsr } from './componentHealth'

describe('evaluateEsr', () => {
  it('flags high ESR vs reference (e.g. 5 Ω vs ~1 Ω limit)', () => {
    const limitMicroohms = 1_000_000
    const measuredMicroohms = 5_000_000
    const r = evaluateEsr({ limitMicroohms, measuredMicroohms })
    expect(r.status).toBe('replace_recommended')
    expect(r.reasons[0]).toContain('5')
    expect(r.reasons[0]).toContain('1')
    expect(r.reasons[0]).toContain('5.0×')
  })
  it('returns ok when below limit', () => {
    const r = evaluateEsr({ limitMicroohms: 1_000_000, measuredMicroohms: 500_000 })
    expect(r.status).toBe('ok')
  })
})
