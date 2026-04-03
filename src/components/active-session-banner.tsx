import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { useCRPC } from '@/lib/convex/crpc'

type Props = {
  userMonitorId: string
  sessionId: string | undefined
  /** When set, Clear / Dismiss keeps you on this board instead of the monitor home. */
  stayOnBoardId?: string
}

export function ActiveSessionBanner({ userMonitorId, sessionId, stayOnBoardId }: Props) {
  const crpc = useCRPC()
  const navigate = useNavigate()

  const clearSessionFromUrl = () => {
    if (stayOnBoardId != null && stayOnBoardId !== '') {
      void navigate({
        to: '/my-monitors/$userMonitorId/boards/$boardId',
        params: { userMonitorId, boardId: stayOnBoardId },
        search: { sessionId: undefined },
        replace: true,
      })
      return
    }
    void navigate({
      to: '/my-monitors/$userMonitorId',
      params: { userMonitorId },
      search: { sessionId: undefined },
      replace: true,
    })
  }

  const { data: sess, isPending } = useQuery({
    ...crpc.measurements.getMySession.queryOptions({ sessionId: sessionId ?? '' }),
    enabled: sessionId != null && sessionId !== '',
  })

  if (!sessionId) return null

  if (isPending) {
    return (
      <div className="mb-4 rounded-xl border border-[var(--line)] bg-[var(--chip-bg)] px-4 py-3 text-sm text-[var(--sea-ink-soft)]">
        Checking session…
      </div>
    )
  }

  if (!sess) {
    return (
      <div className="mb-4 rounded-xl border border-amber-200/80 bg-amber-50/95 px-4 py-3 text-sm text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-100">
        <p className="m-0">That session was not found or is no longer available.</p>
        <button
          type="button"
          className="mt-2 text-sm font-semibold text-[var(--lagoon-deep)] hover:underline"
          onClick={clearSessionFromUrl}
        >
          Dismiss
        </button>
      </div>
    )
  }

  if (sess.userMonitorId !== userMonitorId) {
    return (
      <div className="mb-4 rounded-xl border border-amber-200/80 bg-amber-50/95 px-4 py-3 text-sm text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-100">
        <p className="m-0">
          This session belongs to a different unit. Open that monitor to keep logging under it.
        </p>
        <Link
          to="/my-monitors/$userMonitorId"
          params={{ userMonitorId: sess.userMonitorId }}
          search={{ sessionId: sess.id }}
          className="mt-2 inline-block font-semibold text-[var(--lagoon-deep)] hover:underline"
        >
          Go to {sess.title}
        </Link>
      </div>
    )
  }

  return (
    <div className="mb-6 rounded-xl border border-[color-mix(in_oklab,var(--lagoon-deep)_40%,var(--line))] bg-[color-mix(in_oklab,var(--lagoon-deep)_10%,var(--chip-bg))] px-4 py-3">
      <p className="m-0 text-sm text-[var(--sea-ink)]">
        <span className="font-semibold">Active session:</span>{' '}
        <span className="text-[var(--sea-ink-soft)]">{sess.title}</span>
      </p>
      <p className="mt-1 text-xs text-[var(--sea-ink-soft)]">
        Measurements you save from boards on this unit are tagged with this session until you clear it.
      </p>
      <button
        type="button"
        className="mt-2 text-xs font-semibold text-[var(--lagoon-deep)] hover:underline"
        onClick={clearSessionFromUrl}
      >
        Clear active session
      </button>
    </div>
  )
}
