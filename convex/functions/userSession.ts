import { z } from 'zod'
import { getAuthUserId } from 'better-convex/auth'
import { publicQuery } from '../lib/crpc'

export const getSessionUser = publicQuery
  .meta({ auth: 'optional' })
  .input(z.object({}))
  .output(
    z
      .object({
        id: z.string(),
        email: z.string(),
        name: z.string().nullable(),
      })
      .nullable(),
  )
  .query(async ({ ctx }) => {
    const userId = await getAuthUserId(ctx)
    if (!userId) return null
    const u = await ctx.orm.query.user.findFirst({
      where: { id: userId },
    })
    if (!u) return null
    return {
      id: u.id,
      email: u.email,
      name: u.name ?? null,
    }
  })
