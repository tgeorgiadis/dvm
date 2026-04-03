import { z } from 'zod'
import { eq } from 'better-convex/orm'
import { getAuthUserId } from 'better-convex/auth'
import { CRPCError } from 'better-convex/server'
import { componentMeasurements, measurementSessions } from './schema'
import { publicMutation, publicQuery } from '../lib/crpc'
import type { Id } from './_generated/dataModel'

const valueSchema = z.union([
  z.object({ type: z.literal('capacitance'), picofarads: z.number() }),
  z.object({ type: z.literal('esr'), microOhms: z.number() }),
  z.object({ type: z.literal('resistance'), milliOhms: z.number() }),
])

export const createSession = publicMutation
  .input(
    z.object({
      userMonitorId: z.string(),
      title: z.string().min(1).max(200),
    }),
  )
  .output(z.object({ sessionId: z.string() }))
  .mutation(async ({ ctx, input }) => {
    const userId = await getAuthUserId(ctx)
    if (!userId) {
      throw new CRPCError({ code: 'UNAUTHORIZED', message: 'Sign in required' })
    }
    const owned = await ctx.orm.query.userMonitors.findFirst({
      where: { id: input.userMonitorId as Id<'userMonitors'> },
    })
    if (!owned || (owned.userId as string) !== (userId as string)) {
      throw new CRPCError({ code: 'FORBIDDEN', message: 'Not your monitor' })
    }
    const [row] = await ctx.orm
      .insert(measurementSessions)
      .values({
        userId: userId as Id<'user'>,
        userMonitorId: input.userMonitorId as Id<'userMonitors'>,
        title: input.title,
      })
      .returning({ id: measurementSessions.id })
    if (!row) {
      throw new CRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Could not create session' })
    }
    return { sessionId: row.id }
  })

export const listMySessions = publicQuery
  .meta({ auth: 'optional' })
  .input(z.object({ userMonitorId: z.string().optional() }))
  .output(
    z.array(
      z.object({
        id: z.string(),
        userMonitorId: z.string(),
        monitorDisplayName: z.string(),
        catalogMonitorName: z.string(),
        title: z.string(),
        createdAt: z.string(),
      }),
    ),
  )
  .query(async ({ ctx, input }) => {
    const userId = await getAuthUserId(ctx)
    if (!userId) return []
    const rows = await ctx.orm.query.measurementSessions.findMany({
      where: input.userMonitorId
        ? {
            userId: userId as Id<'user'>,
            userMonitorId: input.userMonitorId as Id<'userMonitors'>,
          }
        : { userId: userId as Id<'user'> },
      orderBy: { createdAt: 'desc' },
      limit: 100,
    })
    const out: Array<{
      id: string
      userMonitorId: string
      monitorDisplayName: string
      catalogMonitorName: string
      title: string
      createdAt: string
    }> = []
    for (const r of rows) {
      const um = await ctx.orm.query.userMonitors.findFirst({
        where: { id: r.userMonitorId as Id<'userMonitors'> },
      })
      const mon =
        um != null
          ? await ctx.orm.query.monitors.findFirst({
              where: { id: um.catalogMonitorId as Id<'monitors'> },
            })
          : null
      out.push({
        id: r.id as string,
        userMonitorId: r.userMonitorId as string,
        monitorDisplayName: um?.displayName ?? '—',
        catalogMonitorName: mon?.name ?? '—',
        title: r.title,
        createdAt:
          r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
      })
    }
    return out
  })

export const getMySession = publicQuery
  .meta({ auth: 'optional' })
  .input(z.object({ sessionId: z.string() }))
  .output(
    z
      .object({
        id: z.string(),
        title: z.string(),
        userMonitorId: z.string(),
      })
      .nullable(),
  )
  .query(async ({ ctx, input }) => {
    const userId = await getAuthUserId(ctx)
    if (!userId) return null
    const row = await ctx.orm.query.measurementSessions.findFirst({
      where: { id: input.sessionId as Id<'measurementSessions'> },
    })
    if (!row || (row.userId as string) !== (userId as string)) return null
    return {
      id: row.id as string,
      title: row.title,
      userMonitorId: row.userMonitorId as string,
    }
  })

export const addMeasurement = publicMutation
  .input(
    z.object({
      placementId: z.string(),
      sessionId: z.string().optional(),
      measurementKind: z.enum(['capacitance', 'esr', 'resistance']),
      value: valueSchema,
      temperatureC: z.number().optional(),
      instrument: z.string().optional(),
      notes: z.string().optional(),
    }),
  )
  .output(z.object({ measurementId: z.string() }))
  .mutation(async ({ ctx, input }) => {
    const userId = await getAuthUserId(ctx)
    if (!userId) {
      throw new CRPCError({ code: 'UNAUTHORIZED', message: 'Sign in required' })
    }
    let sessionId: Id<'measurementSessions'> | undefined
    if (input.sessionId != null && input.sessionId !== '') {
      const sess = await ctx.orm.query.measurementSessions.findFirst({
        where: { id: input.sessionId as Id<'measurementSessions'> },
      })
      if (!sess || (sess.userId as string) !== (userId as string)) {
        throw new CRPCError({ code: 'FORBIDDEN', message: 'Invalid or expired session' })
      }
      sessionId = input.sessionId as Id<'measurementSessions'>
    }
    const [row] = await ctx.orm
      .insert(componentMeasurements)
      .values({
        userId: userId as Id<'user'>,
        placementId: input.placementId as Id<'boardPlacements'>,
        sessionId,
        measurementKind: input.measurementKind,
        value: input.value,
        temperatureC: input.temperatureC,
        instrument: input.instrument,
        notes: input.notes,
      })
      .returning({ id: componentMeasurements.id })
    if (!row) {
      throw new CRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Could not save measurement' })
    }
    return { measurementId: row.id }
  })

/** Marks a measurement as removed; only the owning user may soft-delete. */
export const softDeleteMeasurement = publicMutation
  .input(z.object({ measurementId: z.string().min(1) }))
  .output(z.object({ ok: z.literal(true) }))
  .mutation(async ({ ctx, input }) => {
    const userId = await getAuthUserId(ctx)
    if (!userId) {
      throw new CRPCError({ code: 'UNAUTHORIZED', message: 'Sign in required' })
    }
    const id = input.measurementId as Id<'componentMeasurements'>
    const row = await ctx.orm.query.componentMeasurements.findFirst({
      where: { id },
    })
    if (!row || (row.userId as string) !== (userId as string)) {
      throw new CRPCError({ code: 'NOT_FOUND', message: 'Measurement not found' })
    }
    if (row.deletedAt != null) {
      throw new CRPCError({ code: 'BAD_REQUEST', message: 'Already removed' })
    }
    await ctx.orm
      .update(componentMeasurements)
      .set({ deletedAt: new Date() })
      .where(eq(componentMeasurements.id, id))
    return { ok: true }
  })
