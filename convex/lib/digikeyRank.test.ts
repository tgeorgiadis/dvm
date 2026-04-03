import { describe, expect, it } from 'vitest'
import { operatingTempScoreFromText, scoreDigiKeyProduct } from './digikeyRank'

describe('operatingTempScoreFromText', () => {
  it('reads upper bound from range', () => {
    expect(operatingTempScoreFromText('Operating Temperature -55°C ~ 135°C')).toBe(135)
  })
  it('returns 0 for empty', () => {
    expect(operatingTempScoreFromText('')).toBe(0)
  })
})

describe('scoreDigiKeyProduct', () => {
  it('boosts Nichicon tie-break', () => {
    const a = scoreDigiKeyProduct({
      manufacturer: 'Nichicon',
      description: '125°C',
      parameters: [],
    })
    const b = scoreDigiKeyProduct({
      manufacturer: 'Other',
      description: '125°C',
      parameters: [],
    })
    expect(a.score).toBeGreaterThan(b.score)
  })
})
