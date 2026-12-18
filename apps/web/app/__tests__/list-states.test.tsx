import React, { Suspense } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { QueryClient } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import TopArtists from '../top-artists/page'
import Playlists from '../playlists/page'
import ArtistAlbums from '../artists/[id]/page'
import { createWrapper } from '../../test-utils'
import type { Playlist } from '../../hooks/useSpotify'

const response = (data: unknown, status = 200) =>
  ({ ok: status < 400, status, json: async () => data }) as Response

const resources = [
  { resource: 'artists', path: '/api/top-artists', empty: /Nenhum artista encontrado/ },
  { resource: 'playlists', path: '/api/playlists', empty: /Nenhuma playlist encontrada/ },
  { resource: 'albums', path: '/api/artists/artist1/albums', empty: /Nenhum álbum encontrado/ }
] as const

let client: QueryClient

beforeEach(() => {
  client = new QueryClient()
  client.setQueryData(['session'], { authenticated: true, identity: 'one' })
  client.setQueryData(['profile', 'one'], { id: 'one' })
  vi.mocked(fetch).mockReset()
})

afterEach(() => {
  client.clear()
  vi.restoreAllMocks()
})

async function renderList(resource: string) {
  await act(async () =>
    render(
      <Suspense fallback={<p>Loading route...</p>}>
        {resource === 'artists' ? (
          <TopArtists />
        ) : resource === 'playlists' ? (
          <Playlists />
        ) : (
          <ArtistAlbums params={Promise.resolve({ id: 'artist1' })} />
        )}
      </Suspense>,
      { wrapper: createWrapper(client) }
    )
  )
}

it('renders a playlist with null images using its music fallback and preserves its actions', async () => {
  const playlist: Playlist = { id: 'playlist1', name: 'No cover', images: null }

  vi.mocked(fetch).mockResolvedValue(response({ items: [playlist], next: null }))
  await renderList('playlists')
  const link = await screen.findByRole('link', { name: 'No cover' })

  expect(link).toHaveAttribute('href', 'https://open.spotify.com/playlist/playlist1')
  expect(link.querySelector('svg')).toBeInTheDocument()
  expect(link.querySelector('img')).toBeNull()
  expect(screen.getByRole('button', { name: 'Remover No cover da biblioteca' })).toBeEnabled()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it.each([
  { resource: 'playlists', path: '/api/playlists', type: 'playlist' },
  { resource: 'albums', path: '/api/artists/artist1/albums', type: 'album' }
])('keeps $resource links usable without external_urls', async ({ resource, path, type }) => {
  vi.mocked(fetch).mockImplementation(async (input) => {
    if (new URL(String(input)).pathname !== path) {
      return response({ id: 'artist1', name: 'Artist header' })
    }

    return response({
      items: [{ id: 'resource1', name: 'Open in Spotify', release_date: '2024' }],
      next: null
    })
  })

  await renderList(resource)
  const link = await screen.findByRole('link', { name: /Open in Spotify/ })

  expect(link).toHaveAttribute('href', `https://open.spotify.com/${type}/resource1`)
})

it.each(resources)(
  'shows a successful empty $resource list without an error or next-page button',
  async ({ resource, path, empty }) => {
    let finish!: (value: Response) => void

    vi.mocked(fetch).mockImplementation(async (input) => {
      if (new URL(String(input)).pathname !== path) {
        return response({ id: 'artist1', name: 'Artist header' })
      }

      return new Promise((resolve) => {
        finish = resolve
      })
    })

    await renderList(resource)
    screen.getAllByRole('status').forEach((status) => {
      expect(status).toHaveTextContent(/Carregando/)
    })
    expect(screen.queryByText(empty)).not.toBeInTheDocument()
    await act(async () => finish(response({ items: [], next: null })))
    await screen.findByText(empty)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Carregar mais/ })).not.toBeInTheDocument()
  }
)

it.each(resources)(
  'recovers an initial HTTP failure for $resource without showing an empty list',
  async ({ resource, path, empty }) => {
    let attempts = 0

    vi.mocked(fetch).mockImplementation(async (input) => {
      if (new URL(String(input)).pathname !== path) {
        return response({ id: 'artist1', name: 'Artist header' })
      }

      if (++attempts === 1) {
        return response({ error: 'spotify_unavailable' }, 502)
      }

      return response({ items: [], next: null })
    })
    await renderList(resource)
    await screen.findByRole('alert')
    expect(screen.queryByText(empty)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    await screen.findByText(empty)
    expect(attempts).toBe(2)
  }
)

it.each(resources)(
  'preserves $resource rows on an HTTP pagination failure and retries the same offset',
  async ({ resource, path, empty }) => {
    const offsets: string[] = []

    vi.mocked(fetch).mockImplementation(async (input) => {
      const url = new URL(String(input))

      if (url.pathname !== path) {
        return response({ id: 'artist1', name: 'Artist header' })
      }

      offsets.push(url.searchParams.get('offset')!)

      if (offsets.length === 2) {
        return response({ error: 'spotify_unavailable' }, 502)
      }

      return response({
        items: [
          {
            id: String(offsets.length),
            name: offsets.length === 1 ? 'First row' : 'Next row',
            release_date: '2024-01-01',
            external_urls: { spotify: 'https://open.spotify.com/resource' }
          }
        ],
        next: offsets.length === 1 ? 'https://api.spotify.com/list?offset=20' : null
      })
    })

    await renderList(resource)
    await screen.findByText('First row')
    const link = screen.getByRole('link', { name: /First row/ })

    expect(link).toHaveAttribute(
      'href',
      resource === 'artists' ? '/artists/1' : 'https://open.spotify.com/resource'
    )

    if (resource !== 'artists') {
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    }

    fireEvent.click(screen.getByRole('button', { name: /Carregar mais/ }))
    await screen.findByRole('alert')
    expect(screen.getByText('First row')).toBeInTheDocument()
    expect(screen.queryByText(empty)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    await screen.findByText('Next row')
    expect(screen.getByText('First row')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Carregar mais/ })).not.toBeInTheDocument()
    expect(offsets).toEqual(['0', '20', '20'])
  }
)

it.each(resources)(
  'keeps cached $resource content visible during a background refresh',
  async ({ resource, path }) => {
    let requests = 0
    let finish!: (value: Response) => void

    vi.mocked(fetch).mockImplementation(async (input) => {
      if (new URL(String(input)).pathname !== path) {
        return response({ id: 'artist1', name: 'Artist header' })
      }

      if (++requests === 2) {
        return new Promise((resolve) => {
          finish = resolve
        })
      }

      return response({
        items: [{ id: 'one', name: 'Cached row', release_date: '2024-01-01' }],
        next: null
      })
    })
    await renderList(resource)
    await screen.findByText('Cached row')
    await act(async () => {
      void client.invalidateQueries({
        predicate: (query) =>
          ['top-artists', 'playlists', 'artist-albums'].includes(String(query.queryKey[0]))
      })
    })
    expect(screen.getByText('Cached row')).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    await act(async () =>
      finish(
        response({
          items: [{ id: 'two', name: 'Updated row', release_date: '2024-01-01' }],
          next: null
        })
      )
    )
    await screen.findByText('Updated row')
    expect(screen.queryByText('Cached row')).not.toBeInTheDocument()
  }
)
