import { createRouter as createTanStackRouter } from '@tanstack/react-router'
import { setupRouterSsrQueryIntegration } from '@tanstack/react-router-ssr-query'
import {
  ConvexReactClient,
  getConvexQueryClientSingleton,
  getQueryClientSingleton,
} from 'better-convex/react'
import { routeTree } from './routeTree.gen'
import { createQueryClient } from './lib/convex/query-client'
import { initCRPC } from './lib/convex/crpc'
import { NotFound } from './components/NotFound'

export function getRouter() {
  const convexClientUrl = import.meta.env.VITE_CONVEX_URL as string | undefined
  if (!convexClientUrl) {
    throw new Error('VITE_CONVEX_URL is not set')
  }
  const convexSiteUrl = import.meta.env.VITE_CONVEX_SITE_URL as string | undefined
  if (!convexSiteUrl) {
    throw new Error('VITE_CONVEX_SITE_URL is not set')
  }

  const convex = new ConvexReactClient(convexClientUrl)
  const queryClient = getQueryClientSingleton(createQueryClient)
  const convexQueryClient = getConvexQueryClientSingleton({
    convex,
    queryClient,
  })

  initCRPC(convexSiteUrl)

  const router = createTanStackRouter({
    routeTree,
    context: {
      convex,
      queryClient,
      convexQueryClient,
    },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
    defaultNotFoundComponent: NotFound,
    defaultErrorComponent: ({ error }) => (
      <p className="page-wrap py-8 text-red-600">{String(error)}</p>
    ),
  })

  setupRouterSsrQueryIntegration({
    router,
    queryClient,
  })

  return router
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
