import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient } from '@tanstack/react-query'
import { useAuth, SESSION_KEY } from '../useAuth'
import { createWrapper } from '../../test-utils'

const json = (data: unknown, status = 200) =>
  ({ ok: status < 400, status, json: async () => data }) as Response

beforeEach(() => {
  vi.mocked(fetch).mockReset()
})

describe('shared authentication', () => {
  it('discovers an anonymous session without fetching a protected profile', async () => {
    vi.mocked(fetch).mockResolvedValue(json({ authenticated: false }))
    const { result } = renderHook(() => useAuth(), { wrapper: createWrapper() })

    await waitFor(() => expect(result.current.status).toBe('unauthenticated'))
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch).toHaveBeenCalledWith(
      'http://127.0.0.1:3001/auth/session',
      expect.objectContaining({ credentials: 'include' })
    )
  })
  it('deduplicates session and profile requests for simultaneous consumers', async () => {
    vi.mocked(fetch).mockImplementation(async (input) =>
      String(input).endsWith('/auth/session')
        ? json({ authenticated: true, identity: 'one' })
        : json({ id: 'one', display_name: 'One' })
    )
    const { result } = renderHook(() => ({ layout: useAuth(), page: useAuth() }), {
      wrapper: createWrapper()
    })

    await waitFor(() => expect(result.current.page.isAuthenticated).toBe(true))
    expect(result.current.layout.profile?.id).toBe('one')
    expect(fetch).toHaveBeenCalledTimes(2)
  })
  it('clears private cached data on logout', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    vi.mocked(fetch).mockImplementation(async (input) =>
      String(input).endsWith('/auth/session')
        ? json({ authenticated: true, identity: 'one' })
        : json({ id: 'one', display_name: 'One' })
    )
    const { result } = renderHook(() => useAuth(), { wrapper: createWrapper(client) })

    await waitFor(() => expect(result.current.isAuthenticated).toBe(true))
    client.setQueryData(['playlists', 'one'], ['private'])
    await act(async () => result.current.logout())
    await waitFor(() => expect(result.current.status).toBe('unauthenticated'))
    expect(result.current.profile).toBeUndefined()
    expect(client.getQueryData(['playlists', 'one'])).toBeUndefined()
    expect(client.getQueryData(['profile', 'one'])).toBeUndefined()
  })
  it('isolates profile data when the session identity changes', async () => {
    let identity = 'one'
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    vi.mocked(fetch).mockImplementation(async (input) =>
      String(input).endsWith('/auth/session')
        ? json({ authenticated: true, identity })
        : json({ id: identity })
    )
    const { result } = renderHook(() => useAuth(), { wrapper: createWrapper(client) })

    await waitFor(() => expect(result.current.profile?.id).toBe('one'))
    identity = 'two'
    await act(async () => {
      await client.invalidateQueries({ queryKey: SESSION_KEY })
    })
    await waitFor(() => expect(result.current.profile?.id).toBe('two'))
    expect(client.getQueryData(['profile', 'one'])).toBeUndefined()
  })
  it.each([403, 429, 502, 504])('does not turn a %s into a signed-out session', async (status) => {
    vi.mocked(fetch).mockResolvedValue(json({ error: 'upstream' }, status))
    const { result } = renderHook(() => useAuth(), { wrapper: createWrapper() })

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.status).toBe(status === 403 ? 'blocked' : 'unavailable')
    expect(result.current.error).toBeTruthy()
  })
  it('handles network failure without clearing a known session', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    client.setQueryData(SESSION_KEY, { authenticated: true, identity: 'one' })
    vi.mocked(fetch).mockRejectedValue(new Error('offline'))
    const { result } = renderHook(() => useAuth(), { wrapper: createWrapper(client) })

    await waitFor(() => expect(result.current.status).toBe('unavailable'))
    expect(client.getQueryData(SESSION_KEY)).toEqual({ authenticated: true, identity: 'one' })
  })
})

it('does not bypass Retry-After when another consumer mounts', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = createWrapper(client)

  vi.mocked(fetch).mockResolvedValue(json({ error: 'spotify_rate_limited' }, 429))
  const first = renderHook(() => useAuth(), { wrapper })

  await waitFor(() => expect(first.result.current.status).toBe('unavailable'))
  const second = renderHook(() => useAuth(), { wrapper })

  await waitFor(() => expect(second.result.current.error).toBeTruthy())
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('reuses the shared profile after navigating beyond the former 30-second freshness window', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = createWrapper(client)

  vi.mocked(fetch).mockImplementation(async (input) =>
    String(input).endsWith('/auth/session')
      ? json({ authenticated: true, identity: 'one' })
      : json({ id: 'one', display_name: 'One' })
  )
  const first = renderHook(() => useAuth(), { wrapper })

  await waitFor(() => expect(first.result.current.profile?.id).toBe('one'))
  first.unmount()
  const now = Date.now()

  vi.spyOn(Date, 'now').mockReturnValue(now + 35_000)
  const second = renderHook(() => useAuth(), { wrapper })

  await waitFor(() => expect(second.result.current.isAuthenticated).toBe(true))
  expect(
    vi.mocked(fetch).mock.calls.filter(([url]) => String(url).endsWith('/api/me'))
  ).toHaveLength(1)
  client.clear()
  vi.restoreAllMocks()
})
