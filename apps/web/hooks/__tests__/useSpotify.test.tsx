import React, { StrictMode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useTopArtists, usePlaylists, useAlbums, useRecentlyPlayed } from '../useSpotify'

const page = (ids: string[], next: string | null = null) =>
  ({
    ok: true,
    status: 200,
    json: async () => ({ items: ids.map((id) => ({ id, name: id })), next })
  }) as Response

function wrapper(client: QueryClient) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={client}>
        <StrictMode>{children}</StrictMode>
      </QueryClientProvider>
    )
  }
}

const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })

beforeEach(() => vi.mocked(fetch).mockReset())
afterEach(() => vi.restoreAllMocks())

function useAlbumList(identity: string, enabled: boolean) {
  return useAlbums('artist1', identity, enabled)
}

describe('shared Spotify lists', () => {
  it.each(['artists', 'playlists', 'albums'] as const)(
    'shares the initial %s request through Strict Mode reconnects and remounts',
    async (resource) => {
      const cache = client()
      let finish!: (response: Response) => void

      vi.mocked(fetch).mockImplementation(
        () =>
          new Promise((resolve) => {
            finish = resolve
          })
      )
      const useResource =
        resource === 'artists'
          ? useTopArtists
          : resource === 'playlists'
            ? usePlaylists
            : useAlbumList
      const useSelectedResource = () => useResource('one', true)
      const first = renderHook(useSelectedResource, { wrapper: wrapper(cache) })

      await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
      const second = renderHook(useSelectedResource, { wrapper: wrapper(cache) })

      await act(async () => finish(page(['one'])))
      await waitFor(() => expect(first.result.current.items).toHaveLength(1))
      expect(second.result.current.items).toHaveLength(1)
      first.unmount()
      second.unmount()
      const later = renderHook(useSelectedResource, { wrapper: wrapper(cache) })

      await waitFor(() => expect(later.result.current.items).toHaveLength(1))
      expect(fetch).toHaveBeenCalledTimes(1)
      cache.clear()
    }
  )

  it('does not fetch before authentication', () => {
    const cache = client()

    renderHook(() => useTopArtists(undefined, false), { wrapper: wrapper(cache) })
    expect(fetch).not.toHaveBeenCalled()
    cache.clear()
  })

  it('loads the next offset once without skipping a page on repeated clicks', async () => {
    const cache = client()

    vi.mocked(fetch)
      .mockResolvedValueOnce(
        page(
          Array.from({ length: 20 }, (_, i) => String(i)),
          'next'
        )
      )
      .mockResolvedValueOnce(page(['20', '21']))
    const result = renderHook(() => useTopArtists('one', true), { wrapper: wrapper(cache) })

    await waitFor(() => expect(result.result.current.items).toHaveLength(20))
    act(() => {
      result.result.current.loadMore()
      result.result.current.loadMore()
    })
    await waitFor(() => expect(result.result.current.items).toHaveLength(22))
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(String(vi.mocked(fetch).mock.calls[1][0])).toContain('offset=20')
    expect(result.result.current.hasNextPage).toBe(false)
    cache.clear()
  })

  it('preserves existing rows after a page fails and retries the same offset', async () => {
    const cache = client()

    vi.mocked(fetch)
      .mockResolvedValueOnce(page(['one'], 'next'))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(page(['two']))
    const result = renderHook(() => usePlaylists('one', true), { wrapper: wrapper(cache) })

    await waitFor(() => expect(result.result.current.items).toHaveLength(1))
    act(() => result.result.current.loadMore())
    await waitFor(() => expect(result.result.current.isFetchNextPageError).toBe(true))
    expect(result.result.current.items).toHaveLength(1)
    act(() => result.result.current.retry())
    await waitFor(() => expect(result.result.current.items).toHaveLength(2))
    expect(vi.mocked(fetch).mock.calls[1][0]).toBe(vi.mocked(fetch).mock.calls[2][0])
    cache.clear()
  })

  it('isolates album results when navigating to another artist', async () => {
    const cache = client()

    vi.mocked(fetch).mockImplementation(async (input) =>
      page([String(input).includes('/a/albums') ? 'album-a' : 'album-b'])
    )
    const result = renderHook(({ id }) => useAlbums(id, 'one', true), {
      initialProps: { id: 'a' },
      wrapper: wrapper(cache)
    })

    await waitFor(() => expect(result.result.current.items[0]?.id).toBe('album-a'))
    result.rerender({ id: 'b' })
    expect(result.result.current.items).toEqual([])
    await waitFor(() => expect(result.result.current.items[0]?.id).toBe('album-b'))
    cache.clear()
  })

  it('does not reuse a previous account list or accept its late response', async () => {
    const cache = client()
    let finish!: (response: Response) => void

    vi.mocked(fetch)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve
          })
      )
      .mockResolvedValue(page(['new-account']))
    const result = renderHook(({ identity }) => usePlaylists(identity, true), {
      initialProps: { identity: 'old' },
      wrapper: wrapper(cache)
    })

    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
    await act(async () => {
      await cache.cancelQueries()
      cache.removeQueries()
      result.rerender({ identity: 'new' })
    })
    await waitFor(() => expect(result.result.current.items[0]?.id).toBe('new-account'))
    await act(async () => finish(page(['private-old-account'])))
    expect(result.result.current.items[0]?.id).toBe('new-account')
    expect(cache.getQueryData(['playlists', 'old'])).toBeUndefined()
    cache.clear()
  })
})

it('waits for Retry-After and permits a later explicit retry without requiring a remount', async () => {
  const cache = client()

  vi.mocked(fetch)
    .mockResolvedValueOnce({
      ok: false,
      status: 429,
      headers: new Headers({ 'Retry-After': '60' }),
      json: async () => ({ error: 'spotify_rate_limited' })
    } as Response)
    .mockResolvedValue(page(['recovered']))
  const result = renderHook(() => usePlaylists('one', true), { wrapper: wrapper(cache) })

  await waitFor(() => expect(result.result.current.isError).toBe(true))
  act(() => result.result.current.retry())
  expect(fetch).toHaveBeenCalledTimes(1)
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 61_000)
  act(() => result.result.current.retry())
  await waitFor(() => expect(result.result.current.items[0]?.id).toBe('recovered'))
  expect(fetch).toHaveBeenCalledTimes(2)
  cache.clear()
})

it('keeps listening history fresh for five minutes without refetching on return', () => {
  const cache = client()
  const now = Date.now()

  cache.setQueryData(['recently-played', 'one'], { items: [] })
  const clock = vi.spyOn(Date, 'now').mockReturnValue(now + 120_000)
  const first = renderHook(() => useRecentlyPlayed('one', true), { wrapper: wrapper(cache) })

  expect(first.result.current.isPending).toBe(false)
  expect(fetch).not.toHaveBeenCalled()
  first.unmount()
  clock.mockReturnValue(now + 299_000)
  const second = renderHook(() => useRecentlyPlayed('one', true), { wrapper: wrapper(cache) })

  expect(second.result.current.isPending).toBe(false)
  expect(fetch).not.toHaveBeenCalled()
  cache.clear()
})

it('refreshes listening history after five minutes without hiding cached events', async () => {
  const cache = client()
  const history = (name: string) =>
    ({
      ok: true,
      status: 200,
      json: async () => ({
        items: [{ played_at: '2026-12-10T12:00:00Z', track: { id: 'track', name, artists: [] } }]
      })
    }) as Response

  vi.mocked(fetch)
    .mockResolvedValueOnce(history('Cached song'))
    .mockResolvedValueOnce(history('New song'))
  const first = renderHook(() => useRecentlyPlayed('one', true), { wrapper: wrapper(cache) })

  await waitFor(() => expect(first.result.current.items[0]?.track?.name).toBe('Cached song'))
  first.unmount()
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 301_000)
  const second = renderHook(() => useRecentlyPlayed('one', true), { wrapper: wrapper(cache) })

  expect(second.result.current.items[0]?.track?.name).toBe('Cached song')
  await waitFor(() => expect(second.result.current.items[0]?.track?.name).toBe('New song'))
  expect(fetch).toHaveBeenCalledTimes(2)
  cache.clear()
})
