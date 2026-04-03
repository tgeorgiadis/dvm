import { api, type Api } from '@convex/api'
import { createCRPCContext } from 'better-convex/react'
import type { ComponentProps } from 'react'

type CRPCContext = ReturnType<typeof createCRPCContext<Api>>

let crpcContext: CRPCContext | null = null

export function initCRPC(convexSiteUrl: string) {
  if (!crpcContext) {
    crpcContext = createCRPCContext<Api>({
      api,
      convexSiteUrl,
    })
  }
  return crpcContext
}

function getCRPCContext() {
  if (!crpcContext) {
    throw new Error('CRPC not initialized — call initCRPC in router')
  }
  return crpcContext
}

type CRPCProviderProps = ComponentProps<CRPCContext['CRPCProvider']>

export function CRPCProvider(props: CRPCProviderProps) {
  const { CRPCProvider: Provider } = getCRPCContext()
  return <Provider {...props} />
}

export function useCRPC() {
  return getCRPCContext().useCRPC()
}
