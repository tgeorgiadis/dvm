/**
 * §2-1-2 board list (BVM-D24 family — Operation & Maintenance Manual).
 * Electrical parts (BOM) for BC/BK/BK1/BUF/E/G/HD/PA (Section 9) come from PDF pp.118–159; see `d24ComponentSeed.generated.ts`.
 */
export const D24_BOARD_SEED: Array<{
  code: string
  name: string
  twentyFourInchOnly?: boolean
}> = [
  { code: 'PC', name: 'PC board' },
  { code: 'D', name: 'D board' },
  { code: 'G', name: 'G (power) board' },
  { code: 'BUF', name: 'BUF board', twentyFourInchOnly: true },
  { code: 'E', name: 'E (deflection) board' },
  { code: 'EA', name: 'EA board' },
  { code: 'HD', name: 'HD board' },
  { code: 'BK', name: 'BK board' },
  { code: 'BK1', name: 'BK1 board' },
  { code: 'BC', name: 'BC board' },
  { code: 'YB', name: 'YB board' },
  { code: 'YC', name: 'YC board' },
  { code: 'YA', name: 'YA board' },
  { code: 'TA', name: 'TA board' },
  { code: 'PA', name: 'PA board' },
  { code: 'TB', name: 'TB board' },
  { code: 'C', name: 'C board' },
]
