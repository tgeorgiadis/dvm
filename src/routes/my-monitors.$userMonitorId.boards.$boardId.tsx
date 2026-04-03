import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { BoardPageTable } from '@/components/board-page-table'
import { monitorRouteSearch } from '@/lib/monitorRouteSearch'
import { useCRPC } from '@/lib/convex/crpc'

export const Route = createFileRoute('/my-monitors/$userMonitorId/boards/$boardId')({
  validateSearch: monitorRouteSearch,
  component: UserMonitorBoardComponents,
})

function UserMonitorBoardComponents() {
  const { userMonitorId, boardId } = Route.useParams()
  const { sessionId } = Route.useSearch()
  const crpc = useCRPC()
  const { data: unit } = useQuery(crpc.catalog.getUserMonitor.queryOptions({ userMonitorId }))
  const { data: board } = useQuery(crpc.catalog.getBoard.queryOptions({ boardId }))

  return (
    <BoardPageTable
      boardId={boardId}
      userMonitorId={userMonitorId}
      sessionId={sessionId}
      componentSearch={{ um: userMonitorId, sessionId }}
      breadcrumb={
        <>
          <Link to="/" className="text-[var(--lagoon-deep)] hover:underline">
            Home
          </Link>
          <span className="mx-2">/</span>
          <Link to="/my-monitors" className="text-[var(--lagoon-deep)] hover:underline">
            My Monitors
          </Link>
          <span className="mx-2">/</span>
          <Link
            to="/my-monitors/$userMonitorId"
            params={{ userMonitorId }}
            search={{ sessionId }}
            className="text-[var(--lagoon-deep)] hover:underline"
          >
            {unit?.displayName ?? 'Monitor'}
          </Link>
          <span className="mx-2">/</span>
          <span className="text-[var(--sea-ink)]">{board?.name ?? 'Board'}</span>
        </>
      }
    />
  )
}
