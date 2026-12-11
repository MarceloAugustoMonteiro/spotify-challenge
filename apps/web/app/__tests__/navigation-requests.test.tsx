import React, { StrictMode, useState } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { QueryClient } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Home from '../page'
import TopArtists from '../top-artists/page'
import Playlists from '../playlists/page'
import Profile from '../profile/page'
import { createWrapper } from '../../test-utils'

afterEach(() => vi.restoreAllMocks())

it('uses one Spotify read per resource during Home → Artists → Playlists → Profile → Home', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const calls: string[] = []

  vi.mocked(fetch).mockReset()
  vi.mocked(fetch).mockImplementation(async (input) => {
    const path = new URL(String(input)).pathname

    calls.push(path)
    const data =
      path === '/auth/session'
        ? { authenticated: true, identity: 'one' }
        : path === '/api/me'
          ? { id: 'one', display_name: 'Test profile' }
          : {
              items: [
                { id: path, name: path === '/api/top-artists' ? 'Test artist' : 'Test playlist' }
              ],
              next: null
            }

    return { ok: true, status: 200, json: async () => data } as Response
  })

  function Navigation() {
    const [route, setRoute] = useState('home')

    return (
      <>
        <button onClick={() => setRoute('artists')}>Artists</button>
        <button onClick={() => setRoute('playlists')}>Playlists</button>
        <button onClick={() => setRoute('profile')}>Profile</button>
        <button onClick={() => setRoute('home')}>Home</button>
        {route === 'artists' ? (
          <TopArtists />
        ) : route === 'playlists' ? (
          <Playlists />
        ) : route === 'profile' ? (
          <Profile />
        ) : (
          <Home />
        )}
      </>
    )
  }

  render(
    <StrictMode>
      <Navigation />
    </StrictMode>,
    { wrapper: createWrapper(client) }
  )
  await waitFor(() => expect(calls.filter((path) => path === '/api/me')).toHaveLength(1))
  const now = Date.now()

  vi.spyOn(Date, 'now').mockReturnValue(now + 35_000)
  const user = userEvent.setup()

  await user.click(screen.getByRole('button', { name: 'Artists' }))
  await screen.findByText('Test artist')
  await user.click(screen.getByRole('button', { name: 'Playlists' }))
  await screen.findByText('Test playlist')
  await user.click(screen.getByRole('button', { name: 'Profile' }))
  await screen.findByRole('heading', { name: 'Test profile' })
  await user.click(screen.getByRole('button', { name: 'Home' }))
  await user.click(screen.getByRole('button', { name: 'Artists' }))
  await screen.findByText('Test artist')
  await user.click(screen.getByRole('button', { name: 'Playlists' }))
  await screen.findByText('Test playlist')
  expect(calls.filter((path) => path === '/auth/session')).toHaveLength(2)
  expect(calls.filter((path) => path === '/api/me')).toHaveLength(1)
  expect(calls.filter((path) => path === '/api/top-artists')).toHaveLength(1)
  expect(calls.filter((path) => path === '/api/playlists')).toHaveLength(1)
  expect(calls.filter((path) => path === '/api/recently-played')).toHaveLength(1)
  client.clear()
})

it('shows an initial list failure instead of an empty collection and can retry', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  let attempts = 0

  vi.mocked(fetch).mockReset()
  vi.mocked(fetch).mockImplementation(async (input) => {
    const path = new URL(String(input)).pathname

    if (path === '/api/top-artists' && ++attempts === 1) {
      throw new Error('offline')
    }

    const data =
      path === '/auth/session'
        ? { authenticated: true, identity: 'one' }
        : path === '/api/me'
          ? { id: 'one' }
          : { items: [{ id: 'artist', name: 'Recovered artist' }], next: null }

    return { ok: true, status: 200, json: async () => data } as Response
  })
  render(
    <StrictMode>
      <TopArtists />
    </StrictMode>,
    { wrapper: createWrapper(client) }
  )
  await screen.findByRole('alert')
  expect(screen.queryByText(/Nenhum artista encontrado/)).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
  await screen.findByText('Recovered artist')
  expect(attempts).toBe(2)
  client.clear()
})

it('restarts cached playlist pagination after creation instead of shifting old offsets', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const offsets: string[] = []
  let created = false

  vi.mocked(fetch).mockReset()
  vi.mocked(fetch).mockImplementation(async (input, options) => {
    const url = new URL(String(input))

    if (options?.method === 'POST') {
      created = true

      return { ok: true, status: 201, json: async () => ({ id: 'new' }) } as Response
    }

    let data: unknown

    if (url.pathname === '/auth/session') {
      data = { authenticated: true, identity: 'one' }
    } else if (url.pathname === '/api/me') {
      data = { id: 'one' }
    } else {
      const offset = url.searchParams.get('offset')!

      offsets.push(offset)
      data =
        offset === '0'
          ? {
              items: Array.from({ length: 20 }, (_, i) => ({
                id: `${created ? 'new' : 'old'}-${i}`,
                name: `${created ? 'Updated' : 'Original'} ${i}`
              })),
              next: 'next'
            }
          : { items: [{ id: 'later', name: 'Later page' }], next: null }
    }

    return { ok: true, status: 200, json: async () => data } as Response
  })
  render(
    <StrictMode>
      <Playlists />
    </StrictMode>,
    { wrapper: createWrapper(client) }
  )
  await screen.findByText('Original 0')
  await userEvent.click(screen.getByRole('button', { name: 'Carregar mais' }))
  await screen.findByText('Later page')
  await userEvent.click(screen.getByRole('button', { name: 'Criar playlist' }))
  await userEvent.type(screen.getByPlaceholderText('Minha playlist #1'), 'Study')
  await userEvent.click(screen.getByRole('button', { name: 'Criar' }))
  await screen.findByText('Updated 0')
  expect(screen.queryByText('Later page')).not.toBeInTheDocument()
  expect(screen.queryByText('Original 0')).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Carregar mais' }))
  await screen.findByText('Later page')
  expect(offsets).toEqual(['0', '20', '0', '20'])
  client.clear()
})
