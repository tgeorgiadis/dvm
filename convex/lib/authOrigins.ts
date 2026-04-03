/**
 * Origins for Better Auth `trustedOrigins` and HTTP auth route CORS.
 * Always include localhost so a single Convex deployment accepts local dev even when
 * `SITE_URL` is set to a production app URL in the dashboard.
 *
 * After sign-in on localhost, confirm: cookies on `http://localhost:3000` (session + `convex_jwt`),
 * and `GET /api/auth/get-session` returns a non-null session JSON.
 */
const LOCAL_DEV_ORIGIN = 'http://localhost:3000'

export function uniqueAuthOrigins(): string[] {
  const site = process.env.SITE_URL?.trim()
  const list = [site, LOCAL_DEV_ORIGIN].filter((o): o is string => Boolean(o))
  return [...new Set(list)]
}
