import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { BoardPageTable } from '@/components/board-page-table'
import { useCRPC } from '@/lib/convex/crpc'

export const Route = createFileRoute('/monitors/$slug/boards/$boardId')({
  component: BoardComponents,
})

function BoardComponents() {
  const { slug, boardId } = Route.useParams()
  const crpc = useCRPC()
  const { data: board } = useQuery(crpc.catalog.getBoard.queryOptions({ boardId }))

  return (
    <BoardPageTable
      boardId={boardId}
      breadcrumb={
        <>
          <Link to="/" className="text-[var(--lagoon-deep)] hover:underline">
            Home
          </Link>
          <span className="mx-2">/</span>
          <Link to="/monitors/$slug" params={{ slug }} className="text-[var(--lagoon-deep)] hover:underline">
            {slug}
          </Link>
          <span className="mx-2">/</span>
          <span className="text-[var(--sea-ink)]">{board?.name ?? 'Board'}</span>
        </>
      }
    />
  )
}
