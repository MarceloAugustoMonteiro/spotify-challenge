'use client'
import { useEffect } from 'react'
import { SESSION_KEY } from './useAuth'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { AuthError, read } from '../utils/apiRequest'

interface Image {
  url: string
  height?: number
  width?: number
}

export interface Artist {
  id: string
  name: string
  images?: Image[]
  followers?: { total: number }
}

export interface Album {
  id: string
  name: string
  release_date: string
  images?: Image[]
  external_urls?: { spotify: string }
}

export interface Playlist {
  id: string
  name: string
  images?: Image[]
  owner?: { display_name: string }
  external_urls?: { spotify: string }
}

interface Page<T> {
  items: T[]
  next: string | null
  offset: number
  limit: number
}

const PAGE_SIZE = 20
const CACHE_FRESH_MS = 5 * 60 * 1000

const mayRefetch = (query: { state: { error: Error | null } }) =>
  !(query.state.error instanceof AuthError && query.state.error.retryAt > Date.now())

function useSessionFailure(error: Error | null) {
  const client = useQueryClient()

  useEffect(() => {
    if (error instanceof AuthError && error.status === 401) {
      client.setQueryData(SESSION_KEY, { authenticated: false })
    }
  }, [client, error])
}

function usePages<T extends { id: string }>(
  key: string,
  path: string,
  identity: string | undefined,
  enabled: boolean,
  artistId?: string
) {
  const client = useQueryClient()
  const queryKey = [key, identity, ...(artistId ? [artistId] : [])]
  const query = useInfiniteQuery({
    queryKey,
    // Deliberately do not consume the observer's signal: an in-flight GET must
    // survive Strict Mode's effect reconnect and be shared by the next observer.
    // Logout cancels/removes queries explicitly; identity keys isolate results.
    queryFn: ({ pageParam }) => read<Page<T>>(`${path}?limit=${PAGE_SIZE}&offset=${pageParam}`),
    initialPageParam: 0,
    getNextPageParam: (last, _pages, offset) => {
      if (!last.next || !last.items.length) {
        return undefined
      }

      const next = new URL(last.next, 'https://api.spotify.com').searchParams.get('offset')

      if (
        next &&
        /^\d+$/.test(next) &&
        Number.isSafeInteger(Number(next)) &&
        Number(next) > offset
      ) {
        return Number(next)
      }

      return offset + last.items.length
    },
    enabled: enabled && Boolean(identity),
    staleTime: CACHE_FRESH_MS,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: mayRefetch,
    retryOnMount: false,
    retry: false
  })
  const seen = new Set<string>()
  const items =
    query.data?.pages
      .flatMap((page) => page.items)
      .filter((item) => {
        if (seen.has(item.id)) {
          return false
        }

        seen.add(item.id)

        return true
      }) ?? []

  useSessionFailure(query.error)
  const canRetry = () => !(query.error instanceof AuthError && query.error.retryAt > Date.now())
  const loadMore = () => {
    if (!query.isFetching && query.hasNextPage && canRetry()) {
      void query.fetchNextPage({ cancelRefetch: false })
    }
  }
  const retry = () => {
    if (!canRetry() || query.isFetching) {
      return
    }

    // Re-read query state: repeated clicks before the next render share a fetch.
    if (client.getQueryState(queryKey)?.fetchStatus === 'fetching') {
      return
    }

    if (query.isFetchNextPageError) {
      void query.fetchNextPage({ cancelRefetch: false })
    } else {
      void query.refetch({ cancelRefetch: false })
    }
  }

  return {
    ...query,
    items,
    loadMore,
    retry,
    retryAfter: query.error instanceof AuthError ? query.error.retryAt : 0
  }
}

export function useTopArtists(identity: string | undefined, enabled: boolean) {
  return usePages<Artist>('top-artists', '/api/top-artists', identity, enabled)
}

export function usePlaylists(identity: string | undefined, enabled: boolean) {
  return usePages<Playlist>('playlists', '/api/playlists', identity, enabled)
}

export function useAlbums(id: string, identity: string | undefined, enabled: boolean) {
  return usePages<Album>(
    'artist-albums',
    `/api/artists/${encodeURIComponent(id)}/albums`,
    identity,
    enabled,
    id
  )
}

export function useArtist(id: string, identity: string | undefined, enabled: boolean) {
  const query = useQuery({
    queryKey: ['artist', identity, id],
    queryFn: () => read<Artist>(`/api/artists/${encodeURIComponent(id)}`),
    enabled: enabled && Boolean(identity),
    staleTime: CACHE_FRESH_MS,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: mayRefetch,
    retryOnMount: false,
    retry: false
  })

  useSessionFailure(query.error)

  return query
}
