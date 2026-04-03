import { Link } from '@tanstack/react-router'

export function NotFound() {
  return (
    <div className="page-wrap py-16 text-center">
      <h1 className="text-2xl font-semibold">Not found</h1>
      <p className="mt-2 text-[var(--sea-ink-soft)]">
        <Link to="/" className="text-[var(--sea-ink)] underline">
          Back home
        </Link>
      </p>
    </div>
  )
}
