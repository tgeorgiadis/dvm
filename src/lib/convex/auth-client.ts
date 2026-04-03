import { convexClient } from '@convex-dev/better-auth/client/plugins'
import { createAuthClient } from 'better-auth/react'

const siteUrl =
  typeof window === 'undefined'
    ? (import.meta.env.VITE_SITE_URL as string | undefined)
    : window.location.origin

export const authClient = createAuthClient({
  baseURL: siteUrl,
  sessionOptions: {
    refetchOnWindowFocus: false,
  },
  plugins: [convexClient()],
})
