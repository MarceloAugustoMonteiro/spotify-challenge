import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useRouter } from 'next/navigation'
import { useAuth, type AuthStatus } from '../useAuth'
import { useRequireAuth } from '../useRequireAuth'

vi.mock('../useAuth', () => ({
  useAuth: vi.fn()
}))

vi.mock('next/navigation', () => ({
  useRouter: vi.fn()
}))

function authState(status: AuthStatus): ReturnType<typeof useAuth> {
  const authenticated = status === 'authenticated'

  return {
    status,
    loading: status === 'checking',
    isAuthenticated: authenticated,
    hasSession: authenticated,
    identity: authenticated ? 'session1' : undefined,
    profile: authenticated ? { id: 'user1', display_name: 'Test User' } : undefined,
    error: status === 'blocked' || status === 'unavailable' ? 'Session verification failed' : null,
    retry: vi.fn(),
    retryAfter: 0,
    logout: vi.fn(async () => {})
  }
}

describe('useRequireAuth', () => {
  const router: ReturnType<typeof useRouter> = {
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn()
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(useRouter).mockReturnValue(router)
  })

  it.each(['checking', 'authenticated', 'unauthenticated'] as const)(
    'passes through the complete %s state and redirects only a signed-out user',
    (status) => {
      const auth = authState(status)

      vi.mocked(useAuth).mockReturnValue(auth)
      const { result } = renderHook(() => useRequireAuth())

      expect(result.current).toBe(auth)
      expect(router.push).toHaveBeenCalledTimes(status === 'unauthenticated' ? 1 : 0)
    }
  )

  it('redirects to home only once across rerenders with unchanged authentication', () => {
    vi.mocked(useAuth).mockReturnValue(authState('unauthenticated'))
    const { rerender } = renderHook(() => useRequireAuth())

    expect(router.push).toHaveBeenCalledExactlyOnceWith('/')

    vi.mocked(useAuth).mockReturnValue(authState('unauthenticated'))
    rerender()
    rerender()

    expect(router.push).toHaveBeenCalledExactlyOnceWith('/')
  })

  it.each([
    { from: 'checking', to: 'unauthenticated', redirects: 1 },
    { from: 'checking', to: 'authenticated', redirects: 0 },
    { from: 'authenticated', to: 'unauthenticated', redirects: 1 }
  ] as const)('handles $from → $to', ({ from, to, redirects }) => {
    vi.mocked(useAuth).mockReturnValue(authState(from))
    const { result, rerender } = renderHook(() => useRequireAuth())

    expect(router.push).not.toHaveBeenCalled()

    const nextState = authState(to)

    vi.mocked(useAuth).mockReturnValue(nextState)
    rerender()

    expect(result.current).toBe(nextState)
    expect(router.push).toHaveBeenCalledTimes(redirects)
  })

  it('redirects once after checking → authenticated → unauthenticated', () => {
    vi.mocked(useAuth).mockReturnValue(authState('checking'))
    const { rerender } = renderHook(() => useRequireAuth())

    expect(router.push).not.toHaveBeenCalled()

    vi.mocked(useAuth).mockReturnValue(authState('authenticated'))
    rerender()

    expect(router.push).not.toHaveBeenCalled()

    vi.mocked(useAuth).mockReturnValue(authState('unauthenticated'))
    rerender()

    expect(router.push).toHaveBeenCalledExactlyOnceWith('/')
  })

  it.each(['unavailable', 'blocked'] as const)(
    'preserves the %s error without redirecting, including after a session check',
    (status) => {
      const failure = authState(status)

      vi.mocked(useAuth).mockReturnValue(failure)
      const { result, rerender } = renderHook(() => useRequireAuth())

      expect(result.current).toBe(failure)
      expect(router.push).not.toHaveBeenCalled()

      vi.mocked(useAuth).mockReturnValue(authState('checking'))
      rerender()

      expect(router.push).not.toHaveBeenCalled()

      vi.mocked(useAuth).mockReturnValue(failure)
      rerender()

      expect(result.current.error).toBe(failure.error)
      expect(router.push).not.toHaveBeenCalled()
    }
  )
})
