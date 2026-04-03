/** Shared URL search for `/my-monitors/...` (and boards under it). */
export function monitorRouteSearch(search: Record<string, unknown>) {
  return {
    sessionId:
      typeof search.sessionId === 'string' && search.sessionId.length > 0
        ? search.sessionId
        : undefined,
  }
}
