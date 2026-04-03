import { QueryClientProvider } from '@tanstack/react-query'
import { useRouteContext } from '@tanstack/react-router'
import { ConvexAuthProvider } from 'better-convex/auth/client'
import { CRPCProvider } from './crpc'
import { authClient } from './auth-client'

export function BetterConvexProvider({ children }: { children: React.ReactNode }) {
  const { convex, token } = useRouteContext({ from: '__root__' })
  return (
    <ConvexAuthProvider
      authClient={authClient}
      client={convex}
      initialToken={token}
      onMutationUnauthorized={() => {}}
      onQueryUnauthorized={({ queryName }) => {
        console.warn(`Unauthorized query: ${queryName}`)
      }}
    >
      <QueryProvider>{children}</QueryProvider>
    </ConvexAuthProvider>
  )
}

function QueryProvider({ children }: { children: React.ReactNode }) {
  const { convex, queryClient, convexQueryClient } = useRouteContext({
    from: '__root__',
  })
  return (
    <QueryClientProvider client={queryClient}>
      <CRPCProvider convexClient={convex} convexQueryClient={convexQueryClient}>
        {children}
      </CRPCProvider>
    </QueryClientProvider>
  )
}
