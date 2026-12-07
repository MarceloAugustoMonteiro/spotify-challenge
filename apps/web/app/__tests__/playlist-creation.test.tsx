import React, { StrictMode } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { QueryClient, onlineManager } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Playlists from '../playlists/page'
import { createWrapper } from '../../test-utils'

const response = (data: unknown, status = 200) =>
  ({ ok: status < 400, status, json: async () => data }) as Response

const postCalls = () =>
  vi.mocked(fetch).mock.calls.filter(([, options]) => options?.method === 'POST')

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

async function openForm(name = 'Study playlist') {
  render(
    <StrictMode>
      <Playlists />
    </StrictMode>,
    { wrapper: createWrapper(client) }
  )
  await screen.findByText(/Nenhuma playlist encontrada/)
  const user = userEvent.setup()

  await user.click(screen.getByRole('button', { name: 'Criar playlist' }))

  if (name) {
    await user.type(screen.getByRole('textbox', { name: 'Nome da playlist' }), name)
  }

  return user
}

it.each([
  { name: '', submit: 'click' },
  { name: '', submit: 'Enter' },
  { name: '   ', submit: 'click' },
  { name: '   ', submit: 'Enter' }
])('validates a name of "$name" on $submit and allows correction', async ({ name, submit }) => {
  vi.mocked(fetch).mockResolvedValue(response({ items: [], next: null }))
  const user = await openForm(name)
  const input = screen.getByRole('textbox', { name: 'Nome da playlist' })

  if (submit === 'click') {
    await user.click(screen.getByRole('button', { name: 'Criar' }))
  } else {
    await user.keyboard('{Enter}')
  }

  expect(screen.getByRole('alert')).toHaveTextContent('Dê um nome à sua playlist para continuar.')
  expect(input).toHaveAttribute('aria-invalid', 'true')
  expect(input).toHaveAccessibleDescription('Dê um nome à sua playlist para continuar.')
  expect(input).toHaveFocus()
  expect(postCalls()).toHaveLength(0)

  await user.clear(input)
  await user.type(input, '  Focus playlist  ')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(input).not.toHaveAttribute('aria-invalid')
  await user.click(screen.getByRole('button', { name: 'Criar' }))
  await screen.findByText('Playlist criada.')
  expect(postCalls()).toHaveLength(1)
  expect(JSON.parse(String(postCalls()[0][1]?.body))).toEqual({
    name: 'Focus playlist',
    isPublic: true
  })
})

it('clears validation feedback when reopening the creation dialog', async () => {
  vi.mocked(fetch).mockResolvedValue(response({ items: [], next: null }))
  const user = await openForm('')

  await user.click(screen.getByRole('button', { name: 'Criar' }))
  expect(screen.getByRole('alert')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Fechar criação de playlist' }))
  await user.click(screen.getByRole('button', { name: 'Criar playlist' }))
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(screen.getByRole('textbox', { name: 'Nome da playlist' })).toHaveFocus()
})

it('sends one POST for same-tick submissions, repeated clicks, and Enter while pending', async () => {
  let finish!: (value: Response) => void
  let created = false

  vi.mocked(fetch).mockImplementation(async (_input, options) => {
    if (options?.method === 'POST') {
      return new Promise((resolve) => {
        finish = resolve
      })
    }

    return response({ items: created ? [{ id: 'new', name: 'Study playlist' }] : [], next: null })
  })
  const user = await openForm()
  const input = screen.getByPlaceholderText('Minha playlist #1')
  const form = input.closest('form')!

  act(() => {
    fireEvent.submit(form)
    fireEvent.submit(form)
  })
  const submit = await screen.findByRole('button', { name: 'Criando...' })

  expect(submit).toBeDisabled()
  expect(input).toBeDisabled()
  expect(form).toHaveAttribute('aria-busy', 'true')
  await user.dblClick(submit)
  await user.keyboard('{Enter}{Enter}')
  expect(postCalls()).toHaveLength(1)

  created = true
  await act(async () => finish(response({ id: 'new' }, 201)))
  await screen.findByText('Playlist criada.')
  await screen.findByRole('heading', { name: 'Study playlist' })
  expect(postCalls()).toHaveLength(1)
  await user.click(screen.getByRole('button', { name: 'OK' }))
  await user.click(screen.getByRole('button', { name: 'Criar playlist' }))
  expect(screen.getByPlaceholderText('Minha playlist #1')).toHaveValue('')
})

it.each(['HTTP', 'network'] as const)(
  'does not retry a %s failure and preserves the name for a deliberate resubmission',
  async (failure) => {
    let attempts = 0

    vi.mocked(fetch).mockImplementation(async (_input, options) => {
      if (options?.method !== 'POST') {
        return response({ items: [], next: null })
      }

      if (++attempts === 1) {
        if (failure === 'network') {
          throw new TypeError('Failed to fetch')
        }

        return response({ error: 'spotify_unavailable' }, 502)
      }

      return response({ id: 'new' }, 201)
    })
    const user = await openForm()

    await user.click(screen.getByRole('button', { name: 'Criar' }))
    await screen.findByText(/Antes de tentar novamente, verifique no Spotify/)
    expect(postCalls()).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'OK' }))
    const input = screen.getByPlaceholderText('Minha playlist #1')

    expect(input).toHaveValue('Study playlist')
    expect(input).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Criar' }))
    await screen.findByText('Playlist criada.')
    expect(postCalls()).toHaveLength(2)
  }
)

it('does not queue an offline creation for automatic submission on reconnect', async () => {
  vi.mocked(fetch).mockImplementation(async (_input, options) => {
    if (options?.method === 'POST') {
      throw new TypeError('Failed to fetch')
    }

    return response({ items: [], next: null })
  })
  const user = await openForm()

  act(() => onlineManager.setOnline(false))
  await user.click(screen.getByRole('button', { name: 'Criar' }))
  await screen.findByText(/Não foi possível confirmar a criação/)
  expect(postCalls()).toHaveLength(1)
  await act(async () => onlineManager.setOnline(true))
  expect(postCalls()).toHaveLength(1)
})

it('reports creation success even when refreshing the list fails, without repeating the POST', async () => {
  let created = false

  vi.mocked(fetch).mockImplementation(async (_input, options) => {
    if (options?.method === 'POST') {
      created = true

      return response({ id: 'new' }, 201)
    }

    if (created) {
      throw new Error('offline')
    }

    return response({ items: [], next: null })
  })
  const user = await openForm()

  await user.click(screen.getByRole('button', { name: 'Criar' }))
  await screen.findByText('Playlist criada.')
  await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument())
  expect(screen.queryByText(/Não foi possível confirmar a criação/)).not.toBeInTheDocument()
  expect(postCalls()).toHaveLength(1)
})

it('focuses the labelled name field and restores the create button when dismissed', async () => {
  vi.mocked(fetch).mockResolvedValue(response({ items: [], next: null }))
  const user = await openForm()
  const dialog = screen.getByRole('dialog', { name: 'Dê um nome a sua playlist' })
  const input = screen.getByRole('textbox', { name: 'Nome da playlist' })

  expect(input).toHaveFocus()
  expect(dialog).toHaveAccessibleDescription('Escolha um nome para criar sua playlist no Spotify.')
  fireEvent(dialog, new Event('cancel', { cancelable: true }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Criar playlist' })).toHaveFocus()
  await user.keyboard('{Enter}')
  expect(screen.getByRole('textbox', { name: 'Nome da playlist' })).toHaveFocus()
})
