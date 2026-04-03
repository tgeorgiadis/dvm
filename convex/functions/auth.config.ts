import type { AuthConfig } from 'convex/server'
import { getAuthConfigProvider } from 'better-convex/auth/config'

/**
 * Issuer and signing must both use `CONVEX_SITE_URL` — that is what
 * `@convex-dev/better-auth` does today. A different `iss` (e.g. your app origin)
 * requires an upstream option or fork; see https://github.com/get-convex/better-auth
 */
export default {
  providers: [
    getAuthConfigProvider({
      ...(process.env.JWKS ? { jwks: process.env.JWKS } : {}),
    }),
  ],
} satisfies AuthConfig
