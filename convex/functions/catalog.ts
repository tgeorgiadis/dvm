import { z } from 'zod'
import { getAuthUserId } from 'better-convex/auth'
import { CRPCError } from 'better-convex/server'
import { eq } from 'better-convex/orm'
import { boardPlacements, boards, monitors, parts, userMonitors } from './schema'
import { D24_BOARD_SEED } from './d24Catalog'
import { D24_COMPONENT_SEED, type D24ComponentSeedRow } from './d24ComponentSeed.generated'
import { v } from 'convex/values'
import { evaluateCapacitance, evaluateEsr } from '../lib/componentHealth'
import {
  capacitanceIndicatorMeta,
  esrIndicatorMeta,
  microOhmsFromStoredValue,
  picofaradsFromStoredValue,
} from '../lib/componentMeasureIndicator'
import {
  explainMissingEsrReference,
  parseNominalDisplayForEsr,
  resolveEsrLimitsForPart,
} from '../lib/esr70Lookup'
import { parseSupplierRefs, supplierRefsSchema } from '../lib/supplierRefs'
import { publicMutation, publicQuery } from '../lib/crpc'
import type { Id } from './_generated/dataModel'
import { internal } from './_generated/api'
import { internalMutation, type QueryCtx } from './_generated/server'
import { orm, type MutationCtx } from './generated/server'

const monitorSlug = z.string().min(1)

export const listMonitors = publicQuery
  .input(z.object({}))
  .output(
    z.array(
      z.object({
        id: z.string(),
        slug: z.string(),
        name: z.string(),
        description: z.string().nullable(),
        subModels: z.array(z.string()),
      }),
    ),
  )
  .query(async ({ ctx }) => {
    const rows = await ctx.orm.query.monitors.findMany({
      orderBy: { slug: 'asc' },
      limit: 500,
    })
    return rows.map((m) => ({
      id: m.id,
      slug: m.slug,
      name: m.name,
      description: m.description ?? null,
      subModels: (m.subModels as string[]) ?? [],
    }))
  })

export const listMyMonitors = publicQuery
  .meta({ auth: 'optional' })
  .input(z.object({}))
  .output(
    z.array(
      z.object({
        id: z.string(),
        displayName: z.string(),
        catalogName: z.string(),
        catalogSlug: z.string(),
        createdAt: z.string(),
      }),
    ),
  )
  .query(async ({ ctx }) => {
    const userId = await getAuthUserId(ctx)
    if (!userId) return []
    const rows = await ctx.orm.query.userMonitors.findMany({
      where: { userId: userId as Id<'user'> },
      orderBy: { createdAt: 'desc' },
      limit: 200,
    })
    const out: Array<{
      id: string
      displayName: string
      catalogName: string
      catalogSlug: string
      createdAt: string
    }> = []
    for (const row of rows) {
      const mon = await ctx.orm.query.monitors.findFirst({
        where: { id: row.catalogMonitorId as Id<'monitors'> },
      })
      if (!mon) continue
      out.push({
        id: row.id as string,
        displayName: row.displayName,
        catalogName: mon.name,
        catalogSlug: mon.slug,
        createdAt:
          row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
      })
    }
    return out
  })

export const addUserMonitor = publicMutation
  .input(
    z.object({
      catalogMonitorId: z.string(),
      displayName: z.string().min(1).max(120),
    }),
  )
  .output(z.object({ userMonitorId: z.string() }))
  .mutation(async ({ ctx, input }) => {
    const userId = await getAuthUserId(ctx)
    if (!userId) {
      throw new CRPCError({ code: 'UNAUTHORIZED', message: 'Sign in required' })
    }
    const mon = await ctx.orm.query.monitors.findFirst({
      where: { id: input.catalogMonitorId as Id<'monitors'> },
    })
    if (!mon) {
      throw new CRPCError({ code: 'NOT_FOUND', message: 'Unknown catalog monitor' })
    }
    const [inserted] = await ctx.orm
      .insert(userMonitors)
      .values({
        userId: userId as Id<'user'>,
        catalogMonitorId: mon.id as Id<'monitors'>,
        displayName: input.displayName.trim(),
      })
      .returning({ id: userMonitors.id })
    if (!inserted) {
      throw new CRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Could not add monitor' })
    }
    return { userMonitorId: inserted.id as string }
  })

export const getUserMonitor = publicQuery
  .meta({ auth: 'optional' })
  .input(z.object({ userMonitorId: z.string() }))
  .output(
    z
      .object({
        id: z.string(),
        displayName: z.string(),
        catalogName: z.string(),
        catalogSlug: z.string(),
      })
      .nullable(),
  )
  .query(async ({ ctx, input }) => {
    const userId = await getAuthUserId(ctx)
    if (!userId) return null
    const row = await ctx.orm.query.userMonitors.findFirst({
      where: { id: input.userMonitorId as Id<'userMonitors'> },
    })
    if (!row || (row.userId as string) !== (userId as string)) return null
    const mon = await ctx.orm.query.monitors.findFirst({
      where: { id: row.catalogMonitorId as Id<'monitors'> },
    })
    if (!mon) return null
    return {
      id: row.id as string,
      displayName: row.displayName,
      catalogName: mon.name,
      catalogSlug: mon.slug,
    }
  })

export const getMonitorBySlug = publicQuery
  .input(z.object({ slug: monitorSlug }))
  .output(
    z
      .object({
        id: z.string(),
        slug: z.string(),
        name: z.string(),
        description: z.string().nullable(),
        subModels: z.array(z.string()),
      })
      .nullable(),
  )
  .query(async ({ ctx, input }) => {
    const m = await ctx.orm.query.monitors.findFirst({
      where: { slug: input.slug },
    })
    if (!m) return null
    return {
      id: m.id,
      slug: m.slug,
      name: m.name,
      description: m.description ?? null,
      subModels: (m.subModels as string[]) ?? [],
    }
  })

export const listBoards = publicQuery
  .input(z.object({ monitorSlug: monitorSlug }))
  .output(
    z.array(
      z.object({
        id: z.string(),
        code: z.string(),
        name: z.string(),
        sortOrder: z.number(),
        description: z.string().nullable(),
        twentyFourInchOnly: z.boolean(),
      }),
    ),
  )
  .query(async ({ ctx, input }) => {
    const mon = await ctx.orm.query.monitors.findFirst({
      where: { slug: input.monitorSlug },
    })
    if (!mon) {
      return []
    }
    const rows = await ctx.orm.query.boards.findMany({
      where: { monitorId: mon.id as Id<'monitors'> },
      orderBy: { sortOrder: 'asc' },
      limit: 500,
    })
    return rows.map((b) => ({
      id: b.id,
      code: b.code,
      name: b.name,
      sortOrder: b.sortOrder,
      description: b.description ?? null,
      twentyFourInchOnly: b.twentyFourInchOnly,
    }))
  })

export const getBoard = publicQuery
  .input(z.object({ boardId: z.string().min(1) }))
  .output(
    z
      .object({
        id: z.string(),
        code: z.string(),
        name: z.string(),
        description: z.string().nullable(),
        twentyFourInchOnly: z.boolean(),
      })
      .nullable(),
  )
  .query(async ({ ctx, input }) => {
    const b = await ctx.orm.query.boards.findFirst({
      where: { id: input.boardId as Id<'boards'> },
    })
    if (!b) return null
    return {
      id: b.id,
      code: b.code,
      name: b.name,
      description: b.description ?? null,
      twentyFourInchOnly: b.twentyFourInchOnly,
    }
  })

const placementListRowSchema = z.object({
  id: z.string(),
  refDes: z.string(),
  kind: z.string(),
  nominalDisplay: z.string().nullable(),
  partNumber: z.string().nullable(),
  capacitancePicofarads: z.number().nullable(),
  tolerancePercentMillis: z.number().nullable(),
  voltageRating: z.string().nullable(),
  esrLimitMicroohms: z.number().nullable(),
  applicability: z.string(),
  notes: z.string().nullable(),
  datasheetUrl: z.string().nullable(),
  supplierRefs: supplierRefsSchema.nullable(),
})

export const listComponents = publicQuery
  .input(z.object({ boardId: z.string() }))
  .output(z.array(placementListRowSchema))
  .query(async ({ ctx, input }) => {
    const placements = await ctx.orm.query.boardPlacements.findMany({
      where: { boardId: input.boardId as Id<'boards'> },
      orderBy: { refDes: 'asc' },
      limit: 10_000,
    })
    const partIds = [...new Set(placements.map((p) => p.partId as Id<'parts'>))]
    const partRows =
      partIds.length === 0
        ? []
        : (
            await Promise.all(
              partIds.map((pid) => ctx.orm.query.parts.findFirst({ where: { id: pid } })),
            )
          ).filter((p): p is NonNullable<typeof p> => p != null)
    const partById = new Map(partRows.map((p) => [p.id as string, p]))
    return placements.map((pl) => {
      const p = partById.get(pl.partId as string)
      if (!p) {
        throw new CRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: `listComponents: missing part ${String(pl.partId)} for placement ${pl.id}`,
        })
      }
      return {
        id: pl.id,
        refDes: pl.refDes,
        kind: p.kind,
        nominalDisplay: p.nominalDisplay ?? null,
        partNumber: p.partNumber ?? null,
        capacitancePicofarads: p.capacitancePicofarads ?? null,
        tolerancePercentMillis: p.tolerancePercentMillis ?? null,
        voltageRating: p.voltageRating ?? null,
        esrLimitMicroohms: p.esrLimitMicroohms ?? null,
        applicability: pl.applicability,
        notes: pl.notes ?? null,
        datasheetUrl: p.datasheetUrl ?? null,
        supplierRefs: parseSupplierRefs(p.supplierRefs as unknown),
      }
    })
  })

export const getComponent = publicQuery
  .input(z.object({ componentId: z.string() }))
  .output(
    z
      .object({
        id: z.string(),
        boardId: z.string(),
        refDes: z.string(),
        kind: z.string(),
        nominalDisplay: z.string().nullable(),
        partNumber: z.string().nullable(),
        capacitancePicofarads: z.number().nullable(),
        resistanceMilliohms: z.number().nullable(),
        tolerancePercentMillis: z.number().nullable(),
        voltageRating: z.string().nullable(),
        esrLimitMicroohms: z.number().nullable(),
        applicability: z.string(),
        notes: z.string().nullable(),
        source: z.string().nullable(),
        datasheetUrl: z.string().nullable(),
        monitorSlug: z.string(),
        supplierRefs: supplierRefsSchema.nullable(),
      })
      .nullable(),
  )
  .query(async ({ ctx, input }) => {
    const pl = await ctx.orm.query.boardPlacements.findFirst({
      where: { id: input.componentId as Id<'boardPlacements'> },
    })
    if (!pl) return null
    const p = await ctx.orm.query.parts.findFirst({
      where: { id: pl.partId },
    })
    if (!p) return null
    const brd = await ctx.orm.query.boards.findFirst({
      where: { id: pl.boardId as Id<'boards'> },
    })
    if (!brd) return null
    const mon = await ctx.orm.query.monitors.findFirst({
      where: { id: brd.monitorId as Id<'monitors'> },
    })
    if (!mon) return null
    return {
      id: pl.id,
      boardId: pl.boardId,
      monitorSlug: mon.slug,
      refDes: pl.refDes,
      kind: p.kind,
      nominalDisplay: p.nominalDisplay ?? null,
      partNumber: p.partNumber ?? null,
      capacitancePicofarads: p.capacitancePicofarads ?? null,
      resistanceMilliohms: p.resistanceMilliohms ?? null,
      tolerancePercentMillis: p.tolerancePercentMillis ?? null,
      voltageRating: p.voltageRating ?? null,
      esrLimitMicroohms: p.esrLimitMicroohms ?? null,
      applicability: pl.applicability,
      notes: pl.notes ?? null,
      source: p.source ?? null,
      datasheetUrl: p.datasheetUrl ?? null,
      supplierRefs: parseSupplierRefs(p.supplierRefs as unknown),
    }
  })

const orderListRowSchema = z.object({
  partId: z.string(),
  quantity: z.number().int().positive(),
  partNumber: z.string(),
  kind: z.string(),
  nominalDisplay: z.string().nullable(),
  capacitancePicofarads: z.number().nullable(),
  voltageRating: z.string().nullable(),
  supplierRefs: supplierRefsSchema.nullable(),
})

export const orderListForBoard = publicQuery
  .input(z.object({ boardId: z.string().min(1) }))
  .output(z.array(orderListRowSchema))
  .query(async ({ ctx, input }) => {
    const placements = await ctx.orm.query.boardPlacements.findMany({
      where: { boardId: input.boardId as Id<'boards'> },
      limit: 50_000,
    })
    const counts = new Map<string, number>()
    for (const pl of placements) {
      const pid = pl.partId as string
      counts.set(pid, (counts.get(pid) ?? 0) + 1)
    }
    const rows: z.infer<typeof orderListRowSchema>[] = []
    for (const [partId, quantity] of counts) {
      const p = await ctx.orm.query.parts.findFirst({
        where: { id: partId as Id<'parts'> },
      })
      if (!p) continue
      rows.push({
        partId,
        quantity,
        partNumber: p.partNumber,
        kind: p.kind,
        nominalDisplay: p.nominalDisplay ?? null,
        capacitancePicofarads: p.capacitancePicofarads ?? null,
        voltageRating: p.voltageRating ?? null,
        supplierRefs: parseSupplierRefs(p.supplierRefs as unknown),
      })
    }
    rows.sort((a, b) => a.partNumber.localeCompare(b.partNumber, undefined, { numeric: true }))
    return rows
  })

export const orderListForMonitor = publicQuery
  .input(z.object({ monitorSlug: monitorSlug }))
  .output(z.array(orderListRowSchema))
  .query(async ({ ctx, input }) => {
    const mon = await ctx.orm.query.monitors.findFirst({
      where: { slug: input.monitorSlug },
    })
    if (!mon) return []
    const boardRows = await ctx.orm.query.boards.findMany({
      where: { monitorId: mon.id as Id<'monitors'> },
      limit: 500,
    })
    const counts = new Map<string, number>()
    for (const b of boardRows) {
      const placements = await ctx.orm.query.boardPlacements.findMany({
        where: { boardId: b.id as Id<'boards'> },
        limit: 50_000,
      })
      for (const pl of placements) {
        const pid = pl.partId as string
        counts.set(pid, (counts.get(pid) ?? 0) + 1)
      }
    }
    const rows: z.infer<typeof orderListRowSchema>[] = []
    for (const [partId, quantity] of counts) {
      const p = await ctx.orm.query.parts.findFirst({
        where: { id: partId as Id<'parts'> },
      })
      if (!p) continue
      rows.push({
        partId,
        quantity,
        partNumber: p.partNumber,
        kind: p.kind,
        nominalDisplay: p.nominalDisplay ?? null,
        capacitancePicofarads: p.capacitancePicofarads ?? null,
        voltageRating: p.voltageRating ?? null,
        supplierRefs: parseSupplierRefs(p.supplierRefs as unknown),
      })
    }
    rows.sort((a, b) => a.partNumber.localeCompare(b.partNumber, undefined, { numeric: true }))
    return rows
  })

const measurementValueSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('capacitance'), picofarads: z.number() }),
  z.object({ type: z.literal('esr'), microOhms: z.number() }),
  z.object({ type: z.literal('resistance'), milliOhms: z.number() }),
])

export const evaluateMeasurement = publicQuery
  .input(
    z.object({
      placementId: z.string(),
      value: measurementValueSchema,
    }),
  )
  .output(
    z.object({
      status: z.enum(['ok', 'replace_recommended', 'uncertain']),
      reasons: z.array(z.string()),
      esr: z
        .object({
          effectiveLimitMicroohms: z.number().nullable(),
          chartMaxMicroohms: z.number().nullable(),
          catalogMaxMicroohms: z.number().nullable(),
          referenceLine: z.string().nullable(),
        })
        .optional(),
    }),
  )
  .query(async ({ ctx, input }) => {
    const pl = await ctx.orm.query.boardPlacements.findFirst({
      where: { id: input.placementId as Id<'boardPlacements'> },
    })
    if (!pl) {
      throw new CRPCError({ code: 'NOT_FOUND', message: 'Placement not found' })
    }
    const comp = await ctx.orm.query.parts.findFirst({
      where: { id: pl.partId },
    })
    if (!comp) {
      throw new CRPCError({ code: 'NOT_FOUND', message: 'Part not found for placement' })
    }
    if (input.value.type === 'capacitance') {
      const nominal = comp.capacitancePicofarads
      const tolMillis = comp.tolerancePercentMillis
      if (nominal == null || tolMillis == null) {
        return {
          status: 'uncertain' as const,
          reasons: ['No nominal capacitance or tolerance on file for this part.'],
        }
      }
      const tol = tolMillis / 100
      return evaluateCapacitance({
        nominalPicofarads: nominal,
        measuredPicofarads: input.value.picofarads,
        tolerancePercent: tol,
      })
    }
    if (input.value.type === 'esr') {
      const resolved = resolveEsrLimitsForPart({
        capacitancePicofarads: comp.capacitancePicofarads,
        voltageRating: comp.voltageRating,
        esrLimitMicroohms: comp.esrLimitMicroohms,
        nominalDisplay: comp.nominalDisplay,
      })
      const esrMeta = {
        effectiveLimitMicroohms: resolved.effectiveLimitMicroohms,
        chartMaxMicroohms: resolved.chartMaxMicroohms,
        catalogMaxMicroohms: resolved.catalogMaxMicroohms,
        referenceLine: resolved.referenceLine,
      }
      if (resolved.effectiveLimitMicroohms == null) {
        return {
          status: 'uncertain' as const,
          reasons: [explainMissingEsrReference({
            capacitancePicofarads: comp.capacitancePicofarads,
            voltageRating: comp.voltageRating,
            esrLimitMicroohms: comp.esrLimitMicroohms,
            nominalDisplay: comp.nominalDisplay,
          })],
          esr: esrMeta,
        }
      }
      const evaluated = evaluateEsr({
        limitMicroohms: resolved.effectiveLimitMicroohms,
        measuredMicroohms: input.value.microOhms,
      })
      return { ...evaluated, esr: esrMeta }
    }
    return {
      status: 'uncertain' as const,
      reasons: ['Heuristic not implemented for this measurement type yet.'],
    }
  })

const D24_COMPONENT_SOURCE = 'Sony OM §9 pp.118–159 (generated)'

/** Section-9 seed kinds that carry µF / V in the description line (see `extract_d24_section9_components.py`). */
const D24_SEED_CAPACITOR_KINDS = new Set([
  'electrolytic',
  'ceramic',
  'film_cap',
  'capacitor',
])

/**
 * Maps a manual BOM row to Convex `parts` columns. Fills missing `capacitancePicofarads` / `voltageRating`
 * from `nominalDisplay` so shared Sony part numbers always get structured fields after sync (not only ESR heuristics).
 */
function partFieldsFromSeed(row: D24ComponentSeedRow) {
  let capacitancePicofarads: number | null | undefined = row.capacitancePicofarads
  let voltageRating: string | null | undefined = row.voltageRating

  if (D24_SEED_CAPACITOR_KINDS.has(row.kind)) {
    const parsed = parseNominalDisplayForEsr(row.nominalDisplay)
    if (capacitancePicofarads == null || capacitancePicofarads <= 0) {
      capacitancePicofarads = parsed.capacitancePicofarads ?? capacitancePicofarads
    }
    if (voltageRating == null || String(voltageRating).trim() === '') {
      voltageRating = parsed.voltageRating ?? voltageRating
    }
  }

  return {
    kind: row.kind,
    nominalDisplay: row.nominalDisplay,
    partNumber: row.partNumber,
    capacitancePicofarads:
      capacitancePicofarads != null && capacitancePicofarads > 0 ? capacitancePicofarads : null,
    tolerancePercentMillis: row.tolerancePercentMillis ?? null,
    voltageRating:
      voltageRating != null && String(voltageRating).trim() !== '' ? String(voltageRating).trim() : null,
    source: D24_COMPONENT_SOURCE,
  }
}

async function upsertPartFromSeed(ctx: MutationCtx, row: D24ComponentSeedRow): Promise<Id<'parts'>> {
  const payload = partFieldsFromSeed(row)
  const existing = await ctx.orm.query.parts.findFirst({
    where: { partNumber: row.partNumber },
  })
  if (existing) {
    await ctx.orm
      .update(parts)
      .set(payload)
      .where(eq(parts.id, existing.id as Id<'parts'>))
    return existing.id as Id<'parts'>
  }
  const [inserted] = await ctx.orm.insert(parts).values(payload).returning({ id: parts.id })
  if (!inserted) {
    throw new CRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'upsertPartFromSeed: insert failed' })
  }
  return inserted.id as Id<'parts'>
}

export const seedD24IfEmpty = publicMutation
  .input(z.object({}))
  .output(
    z.object({
      seeded: z.boolean(),
      monitorId: z.string().optional(),
    }),
  )
  .mutation(async ({ ctx }) => {
    const existing = await ctx.orm.query.monitors.findMany({ limit: 1 })
    if (existing.length > 0) {
      return { seeded: false }
    }
    const [mon] = await ctx.orm
      .insert(monitors)
      .values({
        slug: 'bvm-d24',
        name: 'Sony BVM-D24',
        description:
          'BVM-D24E1WA / D24E1WE / D24E1WU family. Board list from Sony Operation & Maintenance Manual §2-1-2.',
        subModels: ['D24E1WU', 'D24E1WE', 'D24E1WA'],
      })
      .returning({ id: monitors.id })
    if (!mon) throw new CRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Seed failed' })
    const monitorId = mon.id as Id<'monitors'>
    let order = 0
    for (const b of D24_BOARD_SEED) {
      await ctx.orm.insert(boards).values({
        monitorId,
        code: b.code,
        name: b.name,
        sortOrder: order++,
        twentyFourInchOnly: b.twentyFourInchOnly ?? false,
        description: b.twentyFourInchOnly
          ? '24-inch models only (per Sony manual).'
          : undefined,
      })
    }
    const boardRows = await ctx.orm.query.boards.findMany({
      where: { monitorId },
      limit: 500,
    })
    const boardIdByCode = new Map<string, Id<'boards'>>(
      boardRows.map((b) => [b.code, b.id as Id<'boards'>]),
    )
    const applicability = 'all_d24' as const
    for (const row of D24_COMPONENT_SEED) {
      const boardId = boardIdByCode.get(row.boardCode)
      if (!boardId) continue
      const partId = await upsertPartFromSeed(ctx, row)
      const existingPl = await ctx.orm.query.boardPlacements.findFirst({
        where: { boardId, refDes: row.refDes, applicability },
      })
      if (existingPl) {
        await ctx.orm
          .update(boardPlacements)
          .set({ partId })
          .where(eq(boardPlacements.id, existingPl.id as Id<'boardPlacements'>))
      } else {
        await ctx.orm.insert(boardPlacements).values({
          boardId,
          refDes: row.refDes,
          applicability,
          partId,
        })
      }
    }
    return { seeded: true, monitorId: monitorId as string }
  })

/**
 * Deletes every `componentMeasurements` row (e.g. legacy `componentId` rows with no `placementId`).
 * If push fails on extra `componentId` or missing `placementId`, temporarily relax that table’s schema
 * (optional `placementId` + optional `componentId: text()`), deploy, run `bunx convex run catalog:wipeAllComponentMeasurements`, then restore strict schema.
 */
export const wipeAllComponentMeasurements = internalMutation({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query('componentMeasurements').collect()
    for (const r of rows) {
      await ctx.db.delete(r._id)
    }
    return { deleted: rows.length }
  },
})

/**
 * Clears `sessionId` on measurements, then deletes all `measurementSessions` (e.g. after schema moved from catalog `monitorId` to `userMonitorId`).
 * Run once if deploy fails on legacy session rows: `bunx convex run catalog:wipeAllMeasurementSessions`
 */
export const wipeAllMeasurementSessions = internalMutation({
  args: {},
  handler: async (ctx) => {
    const meas = await ctx.db.query('componentMeasurements').collect()
    for (const m of meas) {
      if (m.sessionId != null) {
        await ctx.db.patch(m._id, { sessionId: undefined })
      }
    }
    const sessions = await ctx.db.query('measurementSessions').collect()
    for (const s of sessions) {
      await ctx.db.delete(s._id)
    }
    return { clearedMeasurements: meas.length, deletedSessions: sessions.length }
  },
})

const PC_64P_SOCKET_PART = '1-774-525-11'

/**
 * Removes PA-board placements that belong on the PC board (Sony §9 p.9-41 / PDF p.158).
 * Legacy catalogs parsed the footer "PA PC" as one line, so `current_board` stayed PA for CN1–CN12, etc.
 * Safe to run after re-extract + sync; skips placements that have any `componentMeasurements`.
 */
export const removePc64pSocketsMisassignedToPa = internalMutation({
  args: {},
  handler: async (baseCtx) => {
    const ctx = orm.with(baseCtx)
    const mon = await ctx.orm.query.monitors.findFirst({
      where: { slug: 'bvm-d24' },
    })
    if (!mon) {
      return { ok: false as const, reason: 'bvm-d24 monitor not found', deleted: 0, skipped: 0 }
    }
    const boardRows = await ctx.orm.query.boards.findMany({
      where: { monitorId: mon.id as Id<'monitors'> },
      limit: 500,
    })
    const paBoard = boardRows.find((b) => b.code === 'PA')
    if (!paBoard) {
      return { ok: false as const, reason: 'PA board not found', deleted: 0, skipped: 0 }
    }
    const paBoardId = paBoard.id as Id<'boards'>

    const refSet = new Set(
      D24_COMPONENT_SEED.filter(
        (r) =>
          r.boardCode === 'PC' &&
          r.partNumber === PC_64P_SOCKET_PART &&
          /^CN\d+$/.test(r.refDes),
      ).map((r) => r.refDes),
    )

    const applicability = 'all_d24'
    let deleted = 0
    let skipped = 0

    for (const refDes of refSet) {
      const pl = await ctx.orm.query.boardPlacements.findFirst({
        where: { boardId: paBoardId, refDes, applicability },
      })
      if (!pl) continue

      const placementId = pl.id as Id<'boardPlacements'>
      const existingMeas = await baseCtx.db
        .query('componentMeasurements')
        .withIndex('meas_by_placement', (q) => q.eq('placementId', placementId))
        .filter((q) => q.eq(q.field('deletedAt'), undefined))
        .first()
      if (existingMeas != null) {
        skipped += 1
        continue
      }

      await baseCtx.db.delete(placementId)
      deleted += 1
    }

    return { ok: true as const, deleted, skipped }
  },
})

/** Rows per scheduled internal mutation — keeps each execution under Convex read limits (ORM insert checks uniqueness + FKs). */
const D24_COMPONENT_SYNC_CHUNK = 700

/**
 * Scheduled by `syncD24Catalog`. Processes one slice of `D24_COMPONENT_SEED` and chains itself until done.
 */
export const syncD24CatalogComponentsChunk = internalMutation({
  args: { offset: v.number() },
  handler: async (baseCtx, { offset }) => {
    const ctx = orm.with(baseCtx)
    const mon = await ctx.orm.query.monitors.findFirst({
      where: { slug: 'bvm-d24' },
    })
    if (!mon) return

    const boardRows = await ctx.orm.query.boards.findMany({
      where: { monitorId: mon.id as Id<'monitors'> },
      limit: 500,
    })
    const boardIdByCode = new Map<string, Id<'boards'>>(
      boardRows.map((b) => [b.code, b.id as Id<'boards'>]),
    )

    const applicability = 'all_d24' as const
    const slice = D24_COMPONENT_SEED.slice(offset, offset + D24_COMPONENT_SYNC_CHUNK)

    for (const row of slice) {
      const boardId = boardIdByCode.get(row.boardCode)
      if (!boardId) continue

      const payload = partFieldsFromSeed(row)
      const existingPart = await ctx.orm.query.parts.findFirst({
        where: { partNumber: row.partNumber },
      })
      let partId: Id<'parts'>
      if (existingPart) {
        await ctx.orm
          .update(parts)
          .set(payload)
          .where(eq(parts.id, existingPart.id as Id<'parts'>))
        partId = existingPart.id as Id<'parts'>
      } else {
        const [inserted] = await ctx.orm.insert(parts).values(payload).returning({ id: parts.id })
        if (!inserted) continue
        partId = inserted.id as Id<'parts'>
      }

      const existingPl = await ctx.orm.query.boardPlacements.findFirst({
        where: { boardId, refDes: row.refDes, applicability },
      })
      if (existingPl) {
        await ctx.orm
          .update(boardPlacements)
          .set({ partId })
          .where(eq(boardPlacements.id, existingPl.id as Id<'boardPlacements'>))
      } else {
        await ctx.orm.insert(boardPlacements).values({
          boardId,
          refDes: row.refDes,
          applicability,
          partId,
        })
      }
    }

    const nextOffset = offset + D24_COMPONENT_SYNC_CHUNK
    if (nextOffset < D24_COMPONENT_SEED.length) {
      await baseCtx.scheduler.runAfter(0, internal.catalog.syncD24CatalogComponentsChunk, {
        offset: nextOffset,
      })
    }
  },
})

/**
 * Idempotent: ensure BVM-D24 monitor, boards, and Section-9 BOM rows exist; update catalog fields when seed data changes.
 *
 * **Breaking change (parts vs placements):** Older deployments stored BOM on `components` and measurements on `componentId`.
 * After this schema, re-run this sync and remove stale `componentMeasurements` documents if deployment push fails validation.
 */
export const syncD24Catalog = publicMutation
  .input(z.object({}))
  .output(
    z.object({
      monitorId: z.string(),
      boardsCreated: z.number(),
      boardsUpdated: z.number(),
      /** Placement + part upserts run in background chunks (Convex read limit). */
      componentSync: z.enum(['scheduled']),
      componentRowsTotal: z.number(),
      componentChunkSize: z.number(),
    }),
  )
  .mutation(async ({ ctx }) => {
    const existingMon = await ctx.orm.query.monitors.findFirst({
      where: { slug: 'bvm-d24' },
    })
    let monitorId: Id<'monitors'>
    if (!existingMon) {
      const [inserted] = await ctx.orm
        .insert(monitors)
        .values({
          slug: 'bvm-d24',
          name: 'Sony BVM-D24',
          description:
            'BVM-D24E1WA / D24E1WE / D24E1WU family. Board list from Sony Operation & Maintenance Manual §2-1-2.',
          subModels: ['D24E1WU', 'D24E1WE', 'D24E1WA'],
        })
        .returning({ id: monitors.id })
      if (!inserted) {
        throw new CRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'syncD24Catalog: insert monitor failed' })
      }
      monitorId = inserted.id as Id<'monitors'>
    } else {
      await ctx.orm
        .update(monitors)
        .set({
          name: 'Sony BVM-D24',
          description:
            'BVM-D24E1WA / D24E1WE / D24E1WU family. Board list from Sony Operation & Maintenance Manual §2-1-2.',
          subModels: ['D24E1WU', 'D24E1WE', 'D24E1WA'],
        })
        .where(eq(monitors.id, existingMon.id))
      monitorId = existingMon.id as Id<'monitors'>
    }

    let boardsCreated = 0
    let boardsUpdated = 0
    let order = 0
    for (const b of D24_BOARD_SEED) {
      const existingBoard = await ctx.orm.query.boards.findFirst({
        where: { monitorId, code: b.code },
      })
      const description = b.twentyFourInchOnly
        ? '24-inch models only (per Sony manual).'
        : undefined
      const twentyFour = b.twentyFourInchOnly ?? false
      if (existingBoard) {
        await ctx.orm
          .update(boards)
          .set({
            name: b.name,
            sortOrder: order,
            twentyFourInchOnly: twentyFour,
            description,
          })
          .where(eq(boards.id, existingBoard.id))
        boardsUpdated += 1
      } else {
        await ctx.orm.insert(boards).values({
          monitorId,
          code: b.code,
          name: b.name,
          sortOrder: order,
          twentyFourInchOnly: twentyFour,
          description,
        })
        boardsCreated += 1
      }
      order += 1
    }

    await ctx.scheduler.runAfter(0, internal.catalog.syncD24CatalogComponentsChunk, { offset: 0 })

    return {
      monitorId: monitorId as string,
      boardsCreated,
      boardsUpdated,
      componentSync: 'scheduled' as const,
      componentRowsTotal: D24_COMPONENT_SEED.length,
      componentChunkSize: D24_COMPONENT_SYNC_CHUNK,
    }
  })

const measurementIndicatorSchema = z.object({
  kind: z.enum(['ok', 'warn', 'replace']),
  title: z.string(),
  referenceLine: z.string().optional(),
})

const measurementRowSchema = z.object({
  measurementKind: z.string(),
  value: z.unknown(),
  createdAt: z.string(),
  /** Most recent capacitance log for this placement (may be older than `createdAt` if the latest log was ESR, etc.). */
  lastCapacitance: z
    .object({
      measurementId: z.string(),
      value: z.unknown(),
      createdAt: z.string(),
      /** Server-computed heuristic; null when catalog data or stored value is insufficient. */
      indicator: measurementIndicatorSchema.nullable(),
    })
    .nullable(),
  /** Most recent ESR log for this placement. */
  lastEsr: z
    .object({
      measurementId: z.string(),
      value: z.unknown(),
      createdAt: z.string(),
      indicator: measurementIndicatorSchema.nullable(),
    })
    .nullable(),
})

export const myLatestMeasurementByComponent = publicQuery
  .meta({ auth: 'optional' })
  .input(z.object({ placementIds: z.array(z.string()) }))
  .output(z.record(z.string(), measurementRowSchema.nullable()))
  .query(async ({ ctx, input }) => {
    const userId = await getAuthUserId(ctx)
    if (!userId || input.placementIds.length === 0) {
      return {}
    }

    /** Convex `db` reads match stored `measurementKind` strings reliably; ORM rows were missing per-kind picks in practice. */
    const db = (ctx as unknown as QueryCtx).db

    const toIso = (d: unknown) =>
      d instanceof Date
        ? d.toISOString()
        : typeof d === 'number'
          ? new Date(d).toISOString()
          : String(d)

    const uniquePlacementIds = [...new Set(input.placementIds)]

    /** Per placement: one indexed query; all placements run in parallel (was sequential N round-trips). */
    const rowsByPlacement = await Promise.all(
      uniquePlacementIds.map(async (pid) => {
        const rows = await db
          .query('componentMeasurements')
          .withIndex('meas_by_placement', (q) => q.eq('placementId', pid as Id<'boardPlacements'>))
          .filter((q) => q.eq(q.field('userId'), userId))
          .filter((q) => q.eq(q.field('deletedAt'), undefined))
          .order('desc')
          .take(250)
        return { pid, rows }
      }),
    )

    const placements = await Promise.all(
      uniquePlacementIds.map((pid) =>
        ctx.orm.query.boardPlacements.findFirst({
          where: { id: pid as Id<'boardPlacements'> },
        }),
      ),
    )
    const placementById = new Map(
      uniquePlacementIds.map((pid, i) => [pid, placements[i]] as const),
    )

    const uniquePartIds = [
      ...new Set(
        placements
          .filter((p): p is NonNullable<typeof p> => p != null)
          .map((p) => p.partId as string),
      ),
    ]
    const loadedParts =
      uniquePartIds.length === 0
        ? []
        : await Promise.all(
            uniquePartIds.map((partId) =>
              ctx.orm.query.parts.findFirst({ where: { id: partId as Id<'parts'> } }),
            ),
          )
    const partById = new Map(
      uniquePartIds
        .map((id, i) => [id, loadedParts[i]] as const)
        .filter((entry): entry is [string, NonNullable<(typeof loadedParts)[number]>] => entry[1] != null),
    )

    const out: Record<string, z.infer<typeof measurementRowSchema> | null> = {}
    for (const { pid, rows } of rowsByPlacement) {
      if (rows.length === 0) {
        out[pid] = null
        continue
      }
      const top = rows[0]
      let lastCap: { measurementId: string; value: unknown; createdAt: string } | null = null
      let lastEsr: { measurementId: string; value: unknown; createdAt: string } | null = null
      for (const r of rows) {
        const kind = String(r.measurementKind ?? '')
          .toLowerCase()
          .trim()
        if (lastCap === null && kind === 'capacitance') {
          lastCap = {
            measurementId: String(r._id),
            value: r.value,
            createdAt: toIso(r.createdAt),
          }
        }
        if (lastEsr === null && kind === 'esr') {
          lastEsr = {
            measurementId: String(r._id),
            value: r.value,
            createdAt: toIso(r.createdAt),
          }
        }
        if (lastCap !== null && lastEsr !== null) break
      }

      const placement = placementById.get(pid)
      const part =
        placement != null ? partById.get(placement.partId as string) ?? null : null

      const capPf = lastCap != null ? picofaradsFromStoredValue(lastCap.value) : null
      const capIndicator =
        lastCap != null && part != null && capPf != null
          ? capacitanceIndicatorMeta(part.capacitancePicofarads, part.tolerancePercentMillis, capPf)
          : null

      const esrU = lastEsr != null ? microOhmsFromStoredValue(lastEsr.value) : null
      const esrIndicator =
        lastEsr != null && part != null && esrU != null
          ? esrIndicatorMeta({
              esrLimitMicroohms: part.esrLimitMicroohms,
              capacitancePicofarads: part.capacitancePicofarads,
              voltageRating: part.voltageRating,
              nominalDisplay: part.nominalDisplay,
              measuredMicroohms: esrU,
            })
          : null

      out[pid] = {
        measurementKind: top.measurementKind,
        value: top.value,
        createdAt: toIso(top.createdAt),
        lastCapacitance:
          lastCap != null ? { ...lastCap, indicator: capIndicator } : null,
        lastEsr: lastEsr != null ? { ...lastEsr, indicator: esrIndicator } : null,
      }
    }
    return out
  })
