/** Maps server `indicator.kind` to Tailwind classes — presentation only. */

export type MeasureIndicatorKind = 'ok' | 'warn' | 'replace'

export function indicatorDotClass(kind: MeasureIndicatorKind): string {
  switch (kind) {
    case 'ok':
      return 'bg-emerald-500 shadow-[0_0_0_1px_rgba(16,185,129,0.35)]'
    case 'warn':
      return 'bg-amber-500 shadow-[0_0_0_1px_rgba(245,158,11,0.35)]'
    case 'replace':
      return 'bg-red-500 shadow-[0_0_0_1px_rgba(239,68,68,0.35)]'
  }
}
