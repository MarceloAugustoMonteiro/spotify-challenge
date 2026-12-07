import React from 'react'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient } from '@tanstack/react-query'
import LayoutContent from '../LayoutContent'
import Home from '../../app/page'
import Profile from '../../app/profile/page'
import { createWrapper } from '../../test-utils'

const response = (data: unknown) => ({ ok: true, status: 200, json: async () => data }) as Response
let client: QueryClient
let finishSession: (value: Response) => void
let finishProfile: (value: Response) => void

beforeEach(() => {
  client = new QueryClient()
  vi.mocked(fetch).mockReset()
  vi.mocked(fetch).mockImplementation(
    (input) =>
      new Promise((resolve) => {
        if (String(input).endsWith('/auth/session')) {
          finishSession = resolve
        } else {
          finishProfile = resolve
        }
      })
  )
})

afterEach(() => {
  client.clear()
  vi.restoreAllMocks()
})

it('keeps Home empty and the menu noninteractive until authentication finishes', async () => {
  render(
    <LayoutContent>
      <Home />
    </LayoutContent>,
    { wrapper: createWrapper(client) }
  )
  const main = screen.getByRole('main')

  expect(within(main).queryByRole('status')).not.toBeInTheDocument()
  expect(main.textContent).toBe('')
  expect(screen.getByRole('status')).toHaveTextContent('Carregando menu...')
  expect(screen.queryByRole('link')).not.toBeInTheDocument()
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
  await act(async () => finishSession(response({ authenticated: true, identity: 'one' })))
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
  expect(within(main).queryByRole('status')).not.toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent('Carregando menu...')
  await act(async () => finishProfile(response({ id: 'one', display_name: 'One' })))
  await screen.findByRole('link', { name: 'Home' })
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
  expect(fetch).toHaveBeenCalledTimes(2)
})

it('removes the menu skeleton and shows login for an anonymous session without private API reads', async () => {
  render(
    <LayoutContent>
      <Home />
    </LayoutContent>,
    { wrapper: createWrapper(client) }
  )
  expect(screen.getByRole('status')).toHaveTextContent('Carregando menu...')
  await act(async () => finishSession(response({ authenticated: false })))
  await screen.findByRole('button', { name: 'Entrar' })
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
  expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('shows one profile loading region alongside the sidebar skeleton without an intermediate session placeholder', async () => {
  render(
    <LayoutContent>
      <Profile />
    </LayoutContent>,
    { wrapper: createWrapper(client) }
  )
  const main = screen.getByRole('main')

  expect(within(main).getAllByRole('status')).toHaveLength(1)
  expect(within(main).getByRole('status')).toHaveTextContent('Carregando perfil...')
  expect(screen.queryByText('Verificando sua sessão...')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Sair' })).not.toBeInTheDocument()
  await act(async () => finishSession(response({ authenticated: true, identity: 'one' })))
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
  expect(within(main).getAllByRole('status')).toHaveLength(1)
  await act(async () => finishProfile(response({ id: 'one', display_name: 'One' })))
  await screen.findByRole('button', { name: 'Sair' })
  expect(screen.getByRole('link', { name: 'Perfil' })).toBeInTheDocument()
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
})
