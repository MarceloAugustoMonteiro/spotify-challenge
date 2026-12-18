import React, { StrictMode } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { QueryClient } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Home from '../page'
import { createWrapper } from '../../test-utils'
import type { RecentPlay } from '../../hooks/useSpotify'

const response = (data: unknown, status = 200, headers = {}) =>
  ({
    ok: status < 400,
    status,
    headers: new Headers(headers),
    json: async () => data
  }) as Response
const play = (played_at: string, name = 'Repeated song'): RecentPlay => ({
  played_at,
  track: {
    id: 'same',
    type: 'track',
    name,
    artists: [{ name: 'Artist one' }, { name: 'Artist two' }],
    album: { images: [] },
    external_urls: { spotify: 'https://open.spotify.com/track/same' }
  }
})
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

const showHome = () =>
  render(
    <StrictMode>
      <Home />
    </StrictMode>,
    { wrapper: createWrapper(client) }
  )

it('loads one history request in Strict Mode and replaces the skeleton with repeated listening events', async () => {
  let finish!: (value: Response) => void

  vi.mocked(fetch).mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve
      })
  )
  showHome()
  expect(screen.getByRole('status')).toHaveTextContent('Carregando diário musical...')
  expect(screen.getByRole('button', { name: 'Atualizar histórico' })).toBeDisabled()
  expect(screen.queryByText('Seu diário ainda está em branco')).not.toBeInTheDocument()
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
  await act(async () =>
    finish(response({ items: [play('2026-12-10T12:00:00Z'), play('2026-12-10T11:00:00Z')] }))
  )
  expect(await screen.findAllByText('Repeated song')).toHaveLength(2)
  expect(screen.getAllByText('Artist one, Artist two')).toHaveLength(2)
  expect(screen.queryByText('Spotify', { exact: true })).not.toBeInTheDocument()
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
  const links = screen.getAllByRole('link', { name: 'Repeated song Artist one, Artist two' })

  expect(links).toHaveLength(2)
  expect(links[0]).toHaveAttribute('href', 'https://open.spotify.com/track/same')
  expect(links[0]).toHaveAttribute('rel', 'noopener noreferrer')
  expect(screen.getAllByRole('listitem')[0].querySelector('time')).toHaveAttribute(
    'datetime',
    '2026-12-10T12:00:00Z'
  )
  expect(screen.queryByRole('button', { name: 'Carregar mais' })).not.toBeInTheDocument()
})

it('shows a successful empty state without a skeleton or error', async () => {
  vi.mocked(fetch).mockResolvedValue(response({ items: [] }))
  showHome()
  await screen.findByText('Seu diário ainda está em branco')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
})

it('does not request history for an anonymous visitor', async () => {
  client.setQueryData(['session'], { authenticated: false })
  showHome()
  await screen.findByRole('button', { name: 'Entrar' })
  expect(fetch).not.toHaveBeenCalled()
  expect(screen.queryByText('Seu diário musical')).not.toBeInTheDocument()
})

it('waits for session and profile resolution before fetching history', async () => {
  client.clear()
  let finish!: (value: Response) => void

  vi.mocked(fetch).mockImplementation(async (input) => {
    if (String(input).endsWith('/auth/session')) {
      return new Promise((resolve) => {
        finish = resolve
      })
    }

    if (String(input).endsWith('/api/me')) {
      return response({ id: 'one' })
    }

    return response({ items: [] })
  })
  showHome()
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
  expect(screen.queryByText('Seu diário musical')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Entrar' })).not.toBeInTheDocument()
  await act(async () => finish(response({ authenticated: true, identity: 'one' })))
  await screen.findByText('Seu diário ainda está em branco')
  expect(vi.mocked(fetch).mock.calls.map(([url]) => new URL(String(url)).pathname)).toEqual([
    '/auth/session',
    '/api/me',
    '/api/recently-played'
  ])
})

it('reuses fresh history after leaving and returning to the home', async () => {
  vi.mocked(fetch).mockResolvedValue(response({ items: [play('2026-12-10T12:00:00Z')] }))
  const first = showHome()

  await screen.findByText('Repeated song')
  first.unmount()
  showHome()
  expect(screen.getByText('Repeated song')).toBeInTheDocument()
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('recovers an initial network failure through an explicit retry', async () => {
  vi.mocked(fetch)
    .mockRejectedValueOnce(new TypeError('Failed to fetch'))
    .mockResolvedValue(response({ items: [] }))
  showHome()
  await screen.findByRole('alert')
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
  expect(screen.queryByText('Seu diário ainda está em branco')).not.toBeInTheDocument()
  expect(fetch).toHaveBeenCalledTimes(1)
  await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
  await screen.findByText('Seu diário ainda está em branco')
  expect(fetch).toHaveBeenCalledTimes(2)
})

it('retains cached music during refresh and on a later failure without repeating requests', async () => {
  let fail!: (reason: Error) => void

  vi.mocked(fetch)
    .mockResolvedValueOnce(response({ items: [play('2026-12-10T12:00:00Z')] }))
    .mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          fail = reject
        })
    )
  showHome()
  await screen.findByText('Repeated song')
  const button = screen.getByRole('button', { name: 'Atualizar histórico' })

  act(() => {
    button.click()
    button.click()
  })
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
  expect(button).toBeDisabled()
  expect(screen.getByText('Repeated song')).toBeInTheDocument()
  await act(async () => fail(new TypeError('offline')))
  await screen.findByRole('alert')
  expect(screen.getByText('Repeated song')).toBeInTheDocument()
  expect(fetch).toHaveBeenCalledTimes(2)
})

it('offers authorization when the existing session lacks history permission', async () => {
  vi.mocked(fetch).mockResolvedValue(
    response({ error: 'spotify_history_permission_required' }, 403)
  )
  showHome()
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'autorize o acesso às reproduções recentes'
  )
  expect(screen.getByRole('link', { name: 'Autorizar histórico' })).toHaveAttribute(
    'href',
    'http://127.0.0.1:3001/auth/login'
  )
  expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument()
  expect(client.getQueryData(['session'])).toEqual({ authenticated: true, identity: 'one' })
})

it('preserves the Premium restriction message without misidentifying it as missing permission', async () => {
  vi.mocked(fetch).mockResolvedValue(response({ error: 'spotify_owner_premium_required' }, 403))
  showHome()
  expect(await screen.findByRole('alert')).toHaveTextContent('assinatura Spotify Premium ativa')
  expect(screen.queryByRole('link', { name: 'Autorizar histórico' })).not.toBeInTheDocument()
})

it('honors Retry-After instead of immediately retrying a rate limit', async () => {
  vi.mocked(fetch).mockResolvedValue(
    response({ error: 'spotify_rate_limited' }, 429, { 'Retry-After': '60' })
  )
  showHome()
  const retry = await screen.findByRole('button', { name: /Tentar novamente em/ })

  expect(retry).toBeDisabled()
  await userEvent.click(retry)
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('ends an unauthorized session and removes private cached history', async () => {
  vi.mocked(fetch)
    .mockResolvedValueOnce(response({ items: [play('2026-12-10T12:00:00Z')] }))
    .mockResolvedValue(response({ error: 'unauthorized' }, 401))
  showHome()
  await screen.findByText('Repeated song')
  await userEvent.click(screen.getByRole('button', { name: 'Atualizar histórico' }))
  await screen.findByRole('button', { name: 'Entrar' })
  expect(client.getQueryData(['recently-played', 'one'])).toBeUndefined()
})

it('isolates accounts and discards a late response after the previous session is cleared', async () => {
  let finish!: (value: Response) => void

  vi.mocked(fetch)
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        })
    )
    .mockResolvedValue(response({ items: [play('2026-12-10T13:00:00Z', 'New account song')] }))
  showHome()
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
  await act(async () => {
    await client.cancelQueries()
    client.removeQueries({ queryKey: ['recently-played', 'one'] })
    client.setQueryData(['profile', 'two'], { id: 'two' })
    client.setQueryData(['session'], { authenticated: true, identity: 'two' })
  })
  await screen.findByText('New account song')
  await act(async () =>
    finish(response({ items: [play('2026-12-10T12:00:00Z', 'Private old song')] }))
  )
  expect(screen.queryByText('Private old song')).not.toBeInTheDocument()
  expect(client.getQueryData(['recently-played', 'one'])).toBeUndefined()
})
