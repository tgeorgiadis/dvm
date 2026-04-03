/**
 * Board assembly diagram hotspots (normalized 0–1 coords) for click-to-highlight.
 *
 * PA:
 * - **Layout** pp.228–229: PyMuPDF text on PCB drawings.
 * - **Assembly** p.230: two silhouettes (A/B); OCR (RapidOCR) after cropping the left index column.
 *   Index part numbers are ignored for positioning. OCR does not read every small label.
 *
 * Regenerate: `bun run extract-pa-diagram-hotspots`
 */

import {
  PA_BOARD_HOTSPOTS_FROM_PDF,
  PA_BOARD_VIEW_IMAGES,
} from '@/lib/paBoardDiagramHotspots.generated'

export type NormBBox = {
  x: number
  y: number
  w: number
  h: number
}

export type BoardDiagramHotspot = NormBBox & { viewId: string }

export type BoardDiagramView = {
  id: string
  /** Path under Vite `public/` */
  imageSrc: string
  alt: string
  /** Printed manual page number for this sheet */
  manualPage: number
}

export type BoardDiagramBundle = {
  boardCode: string
  title: string
  /** Human-readable manual range */
  manualPagesLabel: string
  views: BoardDiagramView[]
  /** One ref may appear on layout + assembly — multiple boxes across views */
  hotspots: Record<string, BoardDiagramHotspot[]>
}

const PA_DIAGRAM_HOTSPOTS: Record<string, BoardDiagramHotspot[]> = Object.fromEntries(
  Object.entries(PA_BOARD_HOTSPOTS_FROM_PDF).map(([refDes, arr]) => [
    refDes,
    arr.map((h) => ({ viewId: h.viewId, x: h.x, y: h.y, w: h.w, h: h.h })),
  ]),
)

const PA_DIAGRAM_BUNDLE: BoardDiagramBundle = {
  boardCode: 'PA',
  title: 'PA board diagrams (24″)',
  manualPagesLabel: '228–230',
  views: PA_BOARD_VIEW_IMAGES.map((v) => ({
    id: v.id,
    imageSrc: v.imageSrc,
    alt: v.caption,
    manualPage: v.manualPage,
  })),
  hotspots: PA_DIAGRAM_HOTSPOTS,
}

const BY_BOARD_CODE: Record<string, BoardDiagramBundle> = {
  PA: PA_DIAGRAM_BUNDLE,
}

export function getBoardDiagramBundle(boardCode: string): BoardDiagramBundle | null {
  return BY_BOARD_CODE[boardCode] ?? null
}

export function getDiagramHotspots(boardCode: string, refDes: string): BoardDiagramHotspot[] {
  const b = BY_BOARD_CODE[boardCode]
  if (!b) return []
  return b.hotspots[refDes] ?? b.hotspots[refDes.toUpperCase()] ?? []
}

/** First hotspot (for scroll): order follows bundle.views (layout sheets, then assembly A/B). */
export function getDiagramHotspot(boardCode: string, refDes: string): BoardDiagramHotspot | null {
  const b = BY_BOARD_CODE[boardCode]
  if (!b) return null
  const spots = b.hotspots[refDes] ?? b.hotspots[refDes.toUpperCase()] ?? []
  if (spots.length === 0) return null
  const order = b.views.map((v) => v.id)
  const ranked = [...spots].sort((a, c) => order.indexOf(a.viewId) - order.indexOf(c.viewId))
  return ranked[0] ?? null
}
