import React, { StrictMode } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { QueryClient, onlineManager } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Playlists from '../playlists/page'
import { createWrapper } from '../../test-utils'

const playlist = {
  id: 'abc123',
  name: 'Study playlist',
  external_urls: { spotify: 'https://open.spotify.com/playlist/abc123' }
}
const response = (data: unknown, status = 200, headers = {}) =>
  ({
    ok: status < 400,
    status,
    headers: new Headers(headers),
    json: vi.fn(async () => data)
  }) as unknown as Response
const deleteCalls = () =>
  vi.mocked(fetch).mock.calls.filter(([, options]) => options?.method === 'DELETE')
let client: QueryClient

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { mutations: { retry: 2, retryDelay: 0 } } })
  client.setQueryData(['session'], { authenticated: true, identity: 'one' })
  client.setQueryData(['profile', 'one'], { id: 'one' })
  vi.mocked(fetch).mockReset()
})

afterEach(() => {
  client.clear()
  onlineManager.setOnline(true)
  vi.restoreAllMocks()
})

async function openConfirmation() {
  render(
    <StrictMode>
      <Playlists />
    </StrictMode>,
    { wrapper: createWrapper(client) }
  )
  const trigger = await screen.findByRole('button', {
    name: 'Remover Study playlist da biblioteca'
  })
  const user = userEvent.setup()

  await user.click(trigger)

  return { user, trigger, dialog: screen.getByRole('dialog', { name: 'Remover da biblioteca?' }) }
}

it('keeps the Spotify link separate and returns focus to the trash button after keyboard cancellation', async () => {
  vi.mocked(fetch).mockResolvedValue(response({ items: [playlist], next: null }))
  const { trigger, dialog } = await openConfirmation()

  expect(screen.getByRole('link', { name: 'Study playlist' })).toHaveAttribute(
    'href',
    playlist.external_urls.spotify
  )
  expect(trigger.closest('a')).toBeNull()
  expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toHaveFocus()
  expect(dialog).toHaveAccessibleDescription(/continuará disponível para outros seguidores/)
  fireEvent(dialog, new Event('cancel', { cancelable: true }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(trigger).toHaveFocus()
  expect(deleteCalls()).toHaveLength(0)
})

it('sends one DELETE for repeated confirmations, waits for success, and restores a useful focus target', async () => {
  let finish!: (value: Response) => void
  let removed = false
  const emptyResponse = response(undefined, 204)

  vi.mocked(fetch).mockImplementation(async (_input, options) => {
    if (options?.method === 'DELETE') {
      return new Promise((resolve) => {
        finish = resolve
      })
    }

    return response({ items: removed ? [] : [playlist], next: null })
  })
  const { user, dialog } = await openConfirmation()
  const confirm = within(dialog).getByRole('button', { name: 'Remover' })

  act(() => {
    fireEvent.click(confirm)
    fireEvent.click(confirm)
  })
  const pending = await screen.findByRole('button', { name: 'Removendo...' })

  expect(pending).toBeDisabled()
  expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toBeDisabled()
  fireEvent(dialog, new Event('cancel', { cancelable: true }))
  expect(dialog).toBeInTheDocument()
  await user.keyboard('{Enter}{Enter}')
  expect(deleteCalls()).toHaveLength(1)
  expect(String(deleteCalls()[0][0])).toMatch(/\/api\/playlists\/abc123$/)
  expect(deleteCalls()[0][1]).toMatchObject({ credentials: 'include', method: 'DELETE' })

  removed = true
  await act(async () => finish(emptyResponse))
  await screen.findByText('Playlist removida da sua biblioteca.')
  expect(emptyResponse.json).not.toHaveBeenCalled()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: playlist.name })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Criar playlist' })).toHaveFocus()
})

it.each(['HTTP', 'network'] as const)(
  'preserves the playlist after a %s failure and requires an explicit retry',
  async (failure) => {
    let attempts = 0

    vi.mocked(fetch).mockImplementation(async (_input, options) => {
      if (options?.method === 'DELETE') {
        if (++attempts === 1) {
          if (failure === 'network') {
            throw new TypeError('Failed to fetch')
          }

          return response({ error: 'spotify_unavailable' }, 502)
        }

        return response(undefined, 204)
      }

      return response({ items: attempts > 1 ? [] : [playlist], next: null })
    })
    const { user } = await openConfirmation()

    await user.click(screen.getByRole('button', { name: 'Remover' }))
    await screen.findByRole('alert')
    expect(screen.getByRole('heading', { name: playlist.name })).toBeInTheDocument()
    expect(deleteCalls()).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    await screen.findByText('Playlist removida da sua biblioteca.')
    expect(deleteCalls()).toHaveLength(2)
  }
)

it('respects Retry-After and lets the user cancel a rate-limited removal', async () => {
  vi.mocked(fetch).mockImplementation(async (_input, options) =>
    options?.method === 'DELETE'
      ? response({ error: 'spotify_rate_limited' }, 429, { 'Retry-After': '60' })
      : response({ items: [playlist], next: null })
  )
  const { user } = await openConfirmation()

  await user.click(screen.getByRole('button', { name: 'Remover' }))
  expect(await screen.findByRole('button', { name: /Tentar novamente em/ })).toBeDisabled()
  expect(deleteCalls()).toHaveLength(1)
  await user.click(screen.getByRole('button', { name: 'Cancelar' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.getByRole('heading', { name: playlist.name })).toBeInTheDocument()
})

it('ends an unauthorized session without retrying the removal', async () => {
  vi.mocked(fetch).mockImplementation(async (_input, options) =>
    options?.method === 'DELETE'
      ? response({ error: 'unauthorized' }, 401)
      : response({ items: [playlist], next: null })
  )
  const { user } = await openConfirmation()

  await user.click(screen.getByRole('button', { name: 'Remover' }))
  await waitFor(() => expect(client.getQueryData(['session'])).toEqual({ authenticated: false }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(deleteCalls()).toHaveLength(1)
})

it('does not queue an offline removal for automatic submission on reconnect', async () => {
  vi.mocked(fetch).mockImplementation(async (_input, options) => {
    if (options?.method === 'DELETE') {
      throw new TypeError('Failed to fetch')
    }

    return response({ items: [playlist], next: null })
  })
  const { user } = await openConfirmation()

  act(() => onlineManager.setOnline(false))
  await user.click(screen.getByRole('button', { name: 'Remover' }))
  await screen.findByRole('alert')
  await act(async () => onlineManager.setOnline(true))
  expect(deleteCalls()).toHaveLength(1)
})

it('restarts pagination after removal so shifted items are not skipped', async () => {
  let removed = false
  const offsets: number[] = []
  const items = Array.from({ length: 22 }, (_, index) => ({
    id: `p${index}`,
    name: `Playlist ${index}`
  }))

  vi.mocked(fetch).mockImplementation(async (input, options) => {
    if (options?.method === 'DELETE') {
      removed = true

      return response(undefined, 204)
    }

    const offset = Number(new URL(String(input)).searchParams.get('offset'))

    offsets.push(offset)
    const collection = removed ? items.slice(1) : items

    return response({
      items: collection.slice(offset, offset + 20),
      next: offset + 20 < collection.length ? 'next' : null
    })
  })
  render(<Playlists />, { wrapper: createWrapper(client) })
  const user = userEvent.setup()

  await screen.findByText('Playlist 0')
  await user.click(screen.getByRole('button', { name: 'Carregar mais' }))
  await screen.findByText('Playlist 21')
  await user.click(screen.getByRole('button', { name: 'Remover Playlist 0 da biblioteca' }))
  await user.click(screen.getByRole('button', { name: 'Remover' }))
  await screen.findByText('Playlist removida da sua biblioteca.')
  expect(screen.queryByText('Playlist 0')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Carregar mais' }))
  await screen.findByText('Playlist 21')
  expect(screen.getByText('Playlist 20')).toBeInTheDocument()
  expect(offsets).toEqual([0, 20, 0, 20])
})

it('does not report a successful removal as failed when refreshing the collection fails', async () => {
  let removed = false

  vi.mocked(fetch).mockImplementation(async (_input, options) => {
    if (options?.method === 'DELETE') {
      removed = true

      return response(undefined, 204)
    }

    if (removed) {
      throw new TypeError('Failed to fetch')
    }

    return response({ items: [playlist], next: null })
  })
  const { user } = await openConfirmation()

  await user.click(screen.getByRole('button', { name: 'Remover' }))
  await screen.findByText('Playlist removida da sua biblioteca.')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.getByRole('alert')).toBeInTheDocument()
  expect(deleteCalls()).toHaveLength(1)
})
