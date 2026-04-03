import { useMutation } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { createAuthMutations } from 'better-convex/react'
import { useAuth } from 'better-convex/react'
import { authClient } from '@/lib/convex/auth-client'
import ThemeToggle from './ThemeToggle'

const { useSignOutMutationOptions } = createAuthMutations(authClient)

export default function Header() {
  const { isAuthenticated, isLoading } = useAuth()
  const signOut = useMutation(useSignOutMutationOptions())

  return (
    <header className="sticky top-0 z-50 border-b border-[var(--line)] bg-[var(--header-bg)] px-4 backdrop-blur-lg">
      <nav className="page-wrap flex flex-wrap items-center gap-x-3 gap-y-2 py-3 sm:py-4">
        <h2 className="m-0 flex-shrink-0 text-base font-semibold tracking-tight">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-full border border-[var(--chip-line)] bg-[var(--chip-bg)] px-3 py-1.5 text-sm text-[var(--sea-ink)] no-underline shadow-[0_8px_24px_rgba(15,30,50,0.08)] sm:px-4 sm:py-2"
          >
            <span className="h-2 w-2 rounded-full bg-[linear-gradient(90deg,#5a9fd4,#c0c8d4)] shadow-[0_0_8px_rgba(90,159,212,0.5)]" />
            DVM
          </Link>
        </h2>

        <div className="ml-auto flex items-center gap-1.5 sm:ml-0 sm:gap-2">
          <ThemeToggle />
        </div>

        <div className="order-3 flex w-full flex-wrap items-center gap-x-4 gap-y-1 pb-1 text-sm font-semibold sm:order-2 sm:w-auto sm:flex-nowrap sm:pb-0">
          <Link to="/" className="nav-link" activeProps={{ className: 'nav-link is-active' }}>
            Home
          </Link>
          <Link
            to="/my-monitors"
            className="nav-link"
            activeOptions={{ exact: false }}
            activeProps={{ className: 'nav-link is-active' }}
          >
            My Monitors
          </Link>
          <Link to="/sessions" className="nav-link" activeProps={{ className: 'nav-link is-active' }}>
            Sessions
          </Link>
          {isLoading ? null : isAuthenticated ? (
            <button
              type="button"
              className="nav-link cursor-pointer border-0 bg-transparent p-0 font-semibold"
              onClick={() => signOut.mutate({})}
            >
              Sign out
            </button>
          ) : (
            <Link to="/sign-in" className="nav-link" activeProps={{ className: 'nav-link is-active' }}>
              Sign in
            </Link>
          )}
        </div>
      </nav>
    </header>
  )
}
