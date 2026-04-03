import { eq } from 'better-convex/orm'
import { v } from 'convex/values'
import { supplierRefsSchema } from '../lib/supplierRefs'
import type { Id } from './_generated/dataModel'
import { internal } from './_generated/api'
import { internalMutation, internalQuery } from './_generated/server'
import { parts } from './schema'
import { orm } from './generated/server'

/** Paginate all `parts` docs by `_id` for batch DigiKey sync. */
export const listPartIdsPage = internalQuery({
  args: {
    cursor: v.union(v.string(), v.null()),
    pageSize: v.number(),
  },
  handler: async (ctx, { cursor, pageSize }) => {
    const result = await ctx.db
      .query('parts')
      .order('asc')
      .paginate({ cursor: cursor ?? null, numItems: pageSize })
    return {
      partIds: result.page.map((d) => d._id),
      continueCursor: result.continueCursor,
      isDone: result.isDone,
    }
  },
})

/** Used by DigiKey Node actions to load a catalog row. */
export const getPartRow = internalQuery({
  args: { partId: v.id('parts') },
  handler: async (baseCtx, { partId }) => {
    const ctx = orm.with(baseCtx)
    const row = await ctx.orm.query.parts.findFirst({
      where: { id: partId as Id<'parts'> },
    })
    return row ?? null
  },
})

export const setPartSupplierRefs = internalMutation({
  args: {
    partId: v.id('parts'),
    supplierRefs: v.any(),
  },
  handler: async (baseCtx, args) => {
    const parsed = supplierRefsSchema.safeParse(args.supplierRefs)
    if (!parsed.success) {
      return {
        ok: false as const,
        error: `Invalid supplierRefs: ${parsed.error.issues.map((i) => i.message).join('; ')}`,
      }
    }
    const ctx = orm.with(baseCtx)
    await ctx.orm
      .update(parts)
      .set({ supplierRefs: parsed.data })
      .where(eq(parts.id, args.partId as Id<'parts'>))
    return { ok: true as const }
  },
})

export const clearPartSupplierRefs = internalMutation({
  args: {
    partId: v.id('parts'),
  },
  handler: async (baseCtx, { partId }) => {
    const ctx = orm.with(baseCtx)
    await ctx.orm
      .update(parts)
      .set({ supplierRefs: null })
      .where(eq(parts.id, partId as Id<'parts'>))
    return { ok: true as const }
  },
})

/**
 * Schedules chunked DigiKey KeywordSearch for every row in `parts` (owner-only).
 * Run: `npx convex run internal.digikey.kickoffDigiKeySyncAllParts '{"onlyWithoutDigiKey":true}'`
 */
export const kickoffDigiKeySyncAllParts = internalMutation({
  args: {
    /** When true (default), skip rows that already have `supplierRefs.digikey.partNumber`. */
    onlyWithoutDigiKey: v.optional(v.boolean()),
    /** Ms to wait before the next chunk (rate limiting). Default 750. */
    delayMsBetweenChunks: v.optional(v.number()),
    /** Part IDs per action chunk (each ID may call DigiKey API). Default 3. */
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await ctx.scheduler.runAfter(0, internal.digikeyNode.syncDigiKeyAllPartsChunk, {
      cursor: null,
      onlyWithoutDigiKey: args.onlyWithoutDigiKey ?? true,
      delayMsBetweenChunks: args.delayMsBetweenChunks ?? 750,
      pageSize: Math.min(Math.max(args.pageSize ?? 3, 1), 10),
    })
    return { ok: true as const, scheduled: true as const }
  },
})
