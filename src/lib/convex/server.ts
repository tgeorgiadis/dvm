import { getToken } from '@convex-dev/better-auth/utils'
import { api } from '@convex/api'
import { createCallerFactory } from 'better-convex/server'
import { getRequestHeaders } from '@tanstack/react-start/server'

const { createContext, createCaller } = createCallerFactory({
  api,
  convexSiteUrl: process.env.VITE_CONVEX_SITE_URL!,
  convexUrl: process.env.VITE_CONVEX_URL!,
  auth: {
    getToken,
  },
})

const serverCaller = createCaller(async () => {
  const headers = await getRequestHeaders()
  return createContext({ headers })
})

export function runServerCall<T>(fn: (caller: typeof serverCaller) => Promise<T> | T) {
  return fn(serverCaller)
}
