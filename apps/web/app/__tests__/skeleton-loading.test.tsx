import React, { Suspense } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { QueryClient } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import ArtistAlbums from '../artists/[id]/page'
import { createWrapper } from '../../test-utils'

const response = (data: unknown) => ({ ok: true, status: 200, json: async () => data }) as Response
let client: QueryClient

beforeEach(() => {
  client = new QueryClient()
  client.setQueryData(['session'], { authenticated: true, identity: 'one' })
  vi.mocked(fetch).mockReset()
})

afterEach(() => {
  client.clear()
  vi.restoreAllMocks()
})

it('loads the artist header independently without hiding albums already received', async () => {
  client.setQueryData(['profile', 'one'], { id: 'one' })
  let finish!: (value: Response) => void

  vi.mocked(fetch).mockImplementation(async (input) => {
    if (String(input).endsWith('/api/artists/artist1')) {
      return new Promise((resolve) => {
        finish = resolve
      })
    }

    return response({
      items: [{ id: 'album1', name: 'Album ready', release_date: '2024-01-01' }],
      next: null
    })
  })
  const params = Promise.resolve({ id: 'artist1' })

  await act(async () =>
    render(
      <Suspense>
        <ArtistAlbums params={params} />
      </Suspense>,
      { wrapper: createWrapper(client) }
    )
  )
  await screen.findByText('Album ready')
  expect(screen.getByRole('status')).toHaveTextContent('Carregando informações do artista...')
  await act(async () => finish(response({ id: 'artist1', name: 'Artist ready' })))
  await screen.findByRole('heading', { name: 'Artist ready' })
  expect(screen.getByText('Album ready')).toBeInTheDocument()
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
})

it('replaces a failed artist header skeleton without hiding successful album data', async () => {
  client.setQueryData(['profile', 'one'], { id: 'one' })
  let finish!: (value: Response) => void

  vi.mocked(fetch).mockImplementation(async (input) => {
    if (String(input).endsWith('/api/artists/artist1')) {
      return new Promise((resolve) => {
        finish = resolve
      })
    }

    return response({
      items: [{ id: 'album1', name: 'Album ready', release_date: '2024-01-01' }],
      next: null
    })
  })
  const params = Promise.resolve({ id: 'artist1' })

  await act(async () =>
    render(
      <Suspense>
        <ArtistAlbums params={params} />
      </Suspense>,
      { wrapper: createWrapper(client) }
    )
  )
  await screen.findByText('Album ready')
  expect(screen.getByRole('status')).toHaveTextContent('Carregando informações do artista...')
  await act(async () =>
    finish({
      ok: false,
      status: 502,
      json: async () => ({ error: 'spotify_unavailable' })
    } as Response)
  )
  await screen.findByRole('alert')
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
  expect(screen.getByText('Album ready')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeEnabled()
})
