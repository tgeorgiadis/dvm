import { useMutation } from '@tanstack/react-query'
import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { createAuthMutations } from 'better-convex/react'
import { authClient } from '@/lib/convex/auth-client'

const { useSignInMutationOptions, useSignUpMutationOptions } = createAuthMutations(authClient)

export const Route = createFileRoute('/sign-in')({
  component: SignInPage,
})

function SignInPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')

  const signIn = useMutation(
    useSignInMutationOptions({
      onSuccess: async () => {
        await router.navigate({ to: '/' })
      },
    }),
  )
  const signUp = useMutation(
    useSignUpMutationOptions({
      onSuccess: async () => {
        await router.navigate({ to: '/' })
      },
    }),
  )

  return (
    <div className="page-wrap max-w-md px-4 pb-8 pt-6">
      <nav className="mb-4 text-sm">
        <Link to="/" className="text-[var(--lagoon-deep)] hover:underline">
          Home
        </Link>
      </nav>
      <h1 className="text-2xl font-bold text-[var(--sea-ink)]">Sign in</h1>
      <p className="mt-1 text-sm text-[var(--sea-ink-soft)]">Email and password via Better Auth + Convex.</p>

      <form
        className="mt-6 space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          signIn.mutate({ email, password })
        }}
      >
        <label className="block text-sm font-medium text-[var(--sea-ink)]">
          Email
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[var(--chip-bg)] px-3 py-2"
          />
        </label>
        <label className="block text-sm font-medium text-[var(--sea-ink)]">
          Password
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[var(--chip-bg)] px-3 py-2"
          />
        </label>
        <button
          type="submit"
          disabled={signIn.isPending}
          className="w-full rounded-full bg-[var(--lagoon-deep)] py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {signIn.isPending ? 'Signing in…' : 'Sign in'}
        </button>
      </form>

      <div className="mt-8 border-t border-[var(--line)] pt-6">
        <h2 className="text-lg font-semibold text-[var(--sea-ink)]">New account</h2>
        <form
          className="mt-3 space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            signUp.mutate({ email, password, name })
          }}
        >
          <label className="block text-sm font-medium text-[var(--sea-ink)]">
            Display name
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[var(--chip-bg)] px-3 py-2"
            />
          </label>
          <button
            type="submit"
            disabled={signUp.isPending}
            className="w-full rounded-full border border-[var(--line)] py-2 text-sm font-semibold text-[var(--sea-ink)] disabled:opacity-50"
          >
            {signUp.isPending ? 'Creating…' : 'Sign up'}
          </button>
        </form>
      </div>

      {(signIn.error || signUp.error) && (
        <p className="mt-4 text-sm text-red-600">{(signIn.error ?? signUp.error)?.message}</p>
      )}
    </div>
  )
}
