import { describe, expect, it } from 'vitest'
import { esrIndicatorMeta, microOhmsFromStoredValue } from './componentMeasureIndicator'

describe('microOhmsFromStoredValue', () => {
  it('reads microOhms from object', () => {
    expect(microOhmsFromStoredValue({ type: 'esr', microOhms: 5_000_000 })).toBe(5_000_000)
  })
  it('parses JSON string values', () => {
    expect(microOhmsFromStoredValue('{"type":"esr","microOhms":5000000}')).toBe(5_000_000)
  })
})

describe('esrIndicatorMeta', () => {
  it('flags 220 µF @ 16 V when measured ESR is above ESR70 chart max (~0.97 Ω)', () => {
    const r = esrIndicatorMeta({
      esrLimitMicroohms: null,
      capacitancePicofarads: 220_000_000,
      voltageRating: '16V',
      nominalDisplay: null,
      measuredMicroohms: 5_000_000,
    })
    expect(r).not.toBeNull()
    expect(r?.kind).toBe('replace')
  })
})
