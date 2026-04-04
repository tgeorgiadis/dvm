import { describe, expect, it } from 'vitest'
import {
  explainMissingEsrReference,
  maxEsrOhmsEsr70Chart,
  parseNominalDisplayForEsr,
  parseVoltageRatingVdc,
  resolveEsrLimitsForPart,
} from './esr70Lookup'

describe('parseVoltageRatingVdc', () => {
  it('parses common strings', () => {
    expect(parseVoltageRatingVdc('10V')).toBe(10)
    expect(parseVoltageRatingVdc('6.3 V')).toBe(6.3)
    expect(parseVoltageRatingVdc('100VDC')).toBe(100)
  })
  it('parses bare voltage when the field is digits only', () => {
    expect(parseVoltageRatingVdc('16')).toBe(16)
    expect(parseVoltageRatingVdc(' 25 ')).toBe(25)
  })
  it('returns null for empty', () => {
    expect(parseVoltageRatingVdc('')).toBe(null)
    expect(parseVoltageRatingVdc(null)).toBe(null)
  })
})

describe('maxEsrOhmsEsr70Chart', () => {
  it('anchors 4.7 µF @ 10 V to 54 Ω (ESR70 / Panasonic FR row)', () => {
    const pf = 4.7 * 1_000_000
    expect(maxEsrOhmsEsr70Chart(pf, 10)).toBeCloseTo(54, 5)
  })
  it('scales inversely with capacitance at fixed voltage', () => {
    const tenUf = 10 * 1_000_000
    expect(maxEsrOhmsEsr70Chart(tenUf, 10)).toBeCloseTo(54 * (4.7 / 10), 5)
  })
})

describe('parseNominalDisplayForEsr', () => {
  it('parses Sony-style nominal (ASCII uF)', () => {
    const p = parseNominalDisplayForEsr('ELECT 220 uF 20% 16V')
    expect(p.capacitancePicofarads).toBe(220_000_000)
    expect(p.voltageRating).toBe('16V')
  })
  it('parses micro sign µF', () => {
    const p = parseNominalDisplayForEsr('ELECT 220 µF 20% 16V')
    expect(p.capacitancePicofarads).toBe(220_000_000)
    expect(p.voltageRating).toBe('16V')
  })
})

describe('resolveEsrLimitsForPart', () => {
  it('uses ESR70 chart from nominal line when structured C/V are empty', () => {
    const r = resolveEsrLimitsForPart({
      capacitancePicofarads: null,
      voltageRating: null,
      esrLimitMicroohms: null,
      nominalDisplay: 'ELECT 220 uF 20% 16V',
    })
    expect(r.chartMaxMicroohms).not.toBe(null)
    expect(r.effectiveLimitMicroohms).not.toBe(null)
    expect(r.referenceLine).toContain('220')
    expect(r.referenceLine).toContain('16')
  })
  it('uses the stricter of chart and catalog when both exist', () => {
    const chartAt4_7_10V = 54 * 1_000_000
    const r = resolveEsrLimitsForPart({
      capacitancePicofarads: 4.7 * 1_000_000,
      voltageRating: '10V',
      esrLimitMicroohms: chartAt4_7_10V * 2,
    })
    expect(r.chartMaxMicroohms).toBeCloseTo(chartAt4_7_10V, 0)
    expect(r.effectiveLimitMicroohms).toBeCloseTo(chartAt4_7_10V, 0)
  })
  it('uses catalog when chart is unavailable', () => {
    const r = resolveEsrLimitsForPart({
      capacitancePicofarads: null,
      voltageRating: '10V',
      esrLimitMicroohms: 120_000,
    })
    expect(r.chartMaxMicroohms).toBe(null)
    expect(r.effectiveLimitMicroohms).toBe(120_000)
  })
  it('uses the stricter catalog limit when below chart', () => {
    const r = resolveEsrLimitsForPart({
      capacitancePicofarads: 4.7 * 1_000_000,
      voltageRating: '10V',
      esrLimitMicroohms: 40_000_000,
    })
    expect(r.effectiveLimitMicroohms).toBe(40_000_000)
    expect(r.referenceLine).toContain('Catalog ESR limit is stricter')
  })
})

describe('explainMissingEsrReference', () => {
  it('lists missing fields when nothing applies', () => {
    const s = explainMissingEsrReference({
      capacitancePicofarads: null,
      voltageRating: null,
      esrLimitMicroohms: null,
    })
    expect(s).toContain('No voltage rating')
    expect(s).toContain('No nominal capacitance')
    expect(s).toContain('No catalog ESR limit')
  })
})
