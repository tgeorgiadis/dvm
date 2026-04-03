import { registerRoutes } from 'better-convex/auth/http'
import { httpRouter } from 'convex/server'
import { uniqueAuthOrigins } from '../lib/authOrigins'
import { getAuth } from './generated/auth'

const http = httpRouter()

if (!(globalThis as { __BETTER_CONVEX_CODEGEN__?: boolean }).__BETTER_CONVEX_CODEGEN__) {
  registerRoutes(http, getAuth, {
    cors: {
      allowedOrigins: uniqueAuthOrigins(),
    },
  })
}

export default http
