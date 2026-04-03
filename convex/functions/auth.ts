import { convex } from 'better-convex/auth'
import { uniqueAuthOrigins } from '../lib/authOrigins'
import authConfig from './auth.config'
import { defineAuth } from './generated/auth'

export default defineAuth(() => ({
  baseURL: process.env.SITE_URL!,
  emailAndPassword: {
    enabled: true,
  },
  plugins: [
    convex({
      authConfig,
      ...(process.env.JWKS ? { jwks: process.env.JWKS } : {}),
    }),
  ],
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24 * 15,
  },
  trustedOrigins: uniqueAuthOrigins(),
}))
