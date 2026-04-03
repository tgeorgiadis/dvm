import { ChevronLeft, ChevronRight, Minus, Plus, RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  getDiagramHotspot,
  type BoardDiagramBundle,
  type BoardDiagramHotspot,
} from '@/lib/boardDiagramConfig'

const ZOOM_MIN = 0.5
const ZOOM_MAX = 3
const ZOOM_STEP = 0.25
const ZOOM_WHEEL = 0.12

function clampZoom(z: number) {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(z * 100) / 100))
}

/** Short label for sheet tabs (one image at a time). */
function viewTabLabel(view: BoardDiagramBundle['views'][number]): string {
  if (view.id === 'layout1') return 'Layout 1'
  if (view.id === 'layout2') return 'Layout 2'
  if (view.id === 'assemblyA') return 'Assembly A'
  if (view.id === 'assemblyB') return 'Assembly B'
  return `p.${view.manualPage}`
}

type Props = {
  bundle: BoardDiagramBundle
  selectedRefDes: string | null
}

export function BoardDiagramPanel({ bundle, selectedRefDes }: Props) {
  const [zoom, setZoom] = useState(1)
  const [activeViewIndex, setActiveViewIndex] = useState(0)
  const [isPanning, setIsPanning] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const panningRef = useRef(false)
  /** Last pointer position while dragging — incremental deltas avoid fighting other scroll updates. */
  const panLastRef = useRef({ x: 0, y: 0 })
  const spots: BoardDiagramHotspot[] =
    selectedRefDes != null && selectedRefDes !== ''
      ? (bundle.hotspots[selectedRefDes] ?? bundle.hotspots[selectedRefDes.toUpperCase()] ?? [])
      : []

  const view = bundle.views[activeViewIndex] ?? bundle.views[0]

  /** When a ref is chosen in the table, show the sheet that contains it (first match by layout order). */
  useLayoutEffect(() => {
    if (selectedRefDes == null || selectedRefDes === '') return
    const h = getDiagramHotspot(bundle.boardCode, selectedRefDes)
    if (h == null) return
    const idx = bundle.views.findIndex((v) => v.id === h.viewId)
    if (idx >= 0) setActiveViewIndex(idx)
  }, [selectedRefDes, bundle])

  /** Scroll diagram into view after the correct sheet is mounted (parent table “Show” / ref change). */
  useEffect(() => {
    if (selectedRefDes == null || selectedRefDes === '') return
    const h = getDiagramHotspot(bundle.boardCode, selectedRefDes)
    const targetId = h != null ? `board-assembly-diagram-${h.viewId}` : 'board-assembly-diagram'
    document.getElementById(targetId)?.scrollIntoView({ behavior: 'auto', block: 'center' })
  }, [selectedRefDes, bundle.boardCode, activeViewIndex])

  /** New sheet: reset pan so the image isn’t scrolled off-screen. */
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (el) {
      el.scrollLeft = 0
      el.scrollTop = 0
    }
  }, [activeViewIndex])

  const logNormClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>, viewId: string) => {
      if (!import.meta.env.DEV) return
      const el = e.currentTarget
      const r = el.getBoundingClientRect()
      const nx = (e.clientX - r.left) / r.width
      const ny = (e.clientY - r.top) / r.height
      // eslint-disable-next-line no-console -- dev-only hotspot authoring aid
      console.info(
        `[board diagram ${viewId}] normalized click: ${nx.toFixed(4)}, ${ny.toFixed(4)} (scaled box)`,
      )
    },
    [],
  )

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      const delta = e.deltaY > 0 ? -ZOOM_WHEEL : ZOOM_WHEEL
      setZoom((z) => clampZoom(z + delta))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const onPanPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    /** Touch uses native scroll; mouse / pen use drag-to-pan. */
    if (e.pointerType === 'touch') return
    const el = scrollRef.current
    if (!el) return
    /** Stops native image-drag / text selection from stealing pointer events mid-gesture. */
    e.preventDefault()
    panningRef.current = true
    setIsPanning(true)
    panLastRef.current = { x: e.clientX, y: e.clientY }
    el.setPointerCapture(e.pointerId)
  }, [])

  const onPanPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!panningRef.current) return
    const el = scrollRef.current
    if (!el) return
    e.preventDefault()
    const dx = e.clientX - panLastRef.current.x
    const dy = e.clientY - panLastRef.current.y
    panLastRef.current = { x: e.clientX, y: e.clientY }
    el.scrollLeft -= dx
    el.scrollTop -= dy
  }, [])

  const endPan = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!panningRef.current) return
    panningRef.current = false
    setIsPanning(false)
    scrollRef.current?.releasePointerCapture(e.pointerId)
  }, [])

  if (bundle.views.length === 0) return null

  return (
    <section
      id="board-assembly-diagram"
      aria-label={`${bundle.title} diagram`}
      className="mb-4 w-full min-w-0 scroll-mt-4"
    >
      <h2 className="mb-1 text-base font-semibold text-[var(--sea-ink)]">{bundle.title}</h2>
      <p className="mb-2 text-xs leading-snug text-[var(--sea-ink-soft)]">
        <strong className="font-medium text-[var(--sea-ink)]">Drag</strong> to pan ·{' '}
        <kbd className="rounded border border-[var(--line)] bg-[var(--chip-bg)] px-1 font-mono text-[0.7rem]">
          Ctrl
        </kbd>
        +wheel zoom · Tabs switch sheets (a ref may appear on more than one).
      </p>
      <details className="mb-2 text-xs text-[var(--sea-ink-soft)]">
        <summary className="cursor-pointer select-none text-[var(--lagoon-deep)] underline-offset-2 hover:underline">
          Sources &amp; accuracy
        </summary>
        <p className="mt-2 leading-snug">
          Layouts from pp.228–229; assembly silhouettes p.230 (left index column cropped). A/B positions use OCR where
          readable—not every small label.
        </p>
      </details>
      <div
        className="mb-2 flex w-full min-w-0 flex-wrap items-center gap-x-2 gap-y-2"
        role="tablist"
        aria-label="Board diagram sheet"
      >
        <button
          type="button"
          aria-label="Previous sheet"
          disabled={activeViewIndex <= 0}
          onClick={() => setActiveViewIndex((i) => Math.max(0, i - 1))}
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--chip-bg)] text-[var(--sea-ink)] hover:bg-[var(--chip-bg)]/80 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft className="size-4" aria-hidden />
        </button>
        <div className="flex min-w-0 flex-1 flex-wrap gap-1">
          {bundle.views.map((v, i) => (
            <button
              key={v.id}
              type="button"
              role="tab"
              aria-selected={i === activeViewIndex}
              id={`board-diagram-tab-${v.id}`}
              onClick={() => setActiveViewIndex(i)}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                i === activeViewIndex
                  ? 'border-[var(--lagoon-deep)] bg-[var(--lagoon-deep)]/12 text-[var(--sea-ink)]'
                  : 'border-[var(--line)] bg-[var(--chip-bg)] text-[var(--sea-ink-soft)] hover:bg-[var(--chip-bg)]/80 hover:text-[var(--sea-ink)]'
              }`}
            >
              {viewTabLabel(v)}
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-label="Next sheet"
          disabled={activeViewIndex >= bundle.views.length - 1}
          onClick={() => setActiveViewIndex((i) => Math.min(bundle.views.length - 1, i + 1))}
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--chip-bg)] text-[var(--sea-ink)] hover:bg-[var(--chip-bg)]/80 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronRight className="size-4" aria-hidden />
        </button>
        <div className="flex w-full flex-wrap items-center gap-2 border-t border-[var(--line)] pt-2 sm:w-auto sm:border-l sm:border-t-0 sm:pl-3 sm:pt-0">
        <span className="text-xs font-medium text-[var(--sea-ink-soft)]">Zoom</span>
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => setZoom((z) => clampZoom(z - ZOOM_STEP))}
          disabled={zoom <= ZOOM_MIN}
          className="inline-flex size-8 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--chip-bg)] text-[var(--sea-ink)] hover:bg-[var(--chip-bg)]/80 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Minus className="size-4" aria-hidden />
        </button>
        <span className="min-w-[3.5rem] text-center font-mono text-sm text-[var(--sea-ink)]">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => setZoom((z) => clampZoom(z + ZOOM_STEP))}
          disabled={zoom >= ZOOM_MAX}
          className="inline-flex size-8 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--chip-bg)] text-[var(--sea-ink)] hover:bg-[var(--chip-bg)]/80 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Plus className="size-4" aria-hidden />
        </button>
        <button
          type="button"
          aria-label="Reset zoom to 100%"
          onClick={() => setZoom(1)}
          className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--chip-bg)] px-2 py-1.5 text-xs font-medium text-[var(--sea-ink)] hover:bg-[var(--chip-bg)]/80"
        >
          <RotateCcw className="size-3.5" aria-hidden />
          Reset
        </button>
        </div>
      </div>
      <div
        ref={scrollRef}
        onPointerDown={onPanPointerDown}
        onPointerMove={onPanPointerMove}
        onPointerUp={endPan}
        onPointerCancel={endPan}
        className={`max-h-[min(80vh,52rem)] w-full min-w-0 select-none overflow-auto overscroll-contain rounded-xl border border-[var(--line)] bg-[var(--chip-bg)]/40 ${
          isPanning ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        <div className="p-3">
          {view ? (
            <div
              key={view.id}
              id={`board-assembly-diagram-${view.id}`}
              role="tabpanel"
              aria-labelledby={`board-diagram-tab-${view.id}`}
              className="scroll-mt-4"
            >
              <div
                className="relative cursor-inherit"
                style={{ width: `${zoom * 100}%` }}
                onClick={(e) => logNormClick(e, view.id)}
              >
                <img
                  src={view.imageSrc}
                  alt={view.alt}
                  className="block w-full"
                  loading="lazy"
                  draggable={false}
                  onDragStart={(e) => e.preventDefault()}
                />
                {spots
                  .filter((s) => s.viewId === view.id)
                  .map((h, hi) => (
                    <div
                      key={`${view.id}-${hi}`}
                      className="pointer-events-none absolute rounded-sm border-2 border-amber-400 bg-amber-400/15 shadow-[0_0_0_1px_rgba(0,0,0,0.25)]"
                      style={{
                        left: `${h.x * 100}%`,
                        top: `${h.y * 100}%`,
                        width: `${h.w * 100}%`,
                        height: `${h.h * 100}%`,
                      }}
                    />
                  ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
      {selectedRefDes != null && spots.length === 0 ? (
        <p className="mt-2 text-xs text-[var(--sea-ink-soft)]">
          No diagram position for <span className="font-mono">{selectedRefDes}</span> on pp.
          {bundle.manualPagesLabel}. Regenerate:{' '}
          <code className="rounded bg-[var(--chip-bg)] px-1">bun run extract-pa-diagram-hotspots</code>.
        </p>
      ) : null}
      {import.meta.env.DEV ? (
        <p className="mt-2 text-xs text-[var(--sea-ink-soft)]">
          Dev: click a sheet to log normalized coordinates.
        </p>
      ) : null}
    </section>
  )
}
