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
let finishHistory: (value: Response) => void

beforeEach(() => {
  client = new QueryClient()
  vi.mocked(fetch).mockReset()
  vi.mocked(fetch).mockImplementation(
    (input) =>
      new Promise((resolve) => {
        if (String(input).endsWith('/auth/session')) {
          finishSession = resolve
        } else if (String(input).endsWith('/api/recently-played')) {
          finishHistory = resolve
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

it('waits for a confirmed session before displaying the menu and for authentication before displaying the diary', async () => {
  render(
    <LayoutContent>
      <Home />
    </LayoutContent>,
    { wrapper: createWrapper(client) }
  )
  const main = screen.getByRole('main')

  expect(screen.queryByRole('status')).not.toBeInTheDocument()
  expect(screen.queryByText('Seu diário musical')).not.toBeInTheDocument()
  expect(screen.queryByRole('link')).not.toBeInTheDocument()
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
  await act(async () => finishSession(response({ authenticated: true, identity: 'one' })))
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
  expect(screen.getByRole('main')).toBe(main)
  expect(within(main).queryByRole('status')).not.toBeInTheDocument()
  expect(screen.queryByText('Seu diário musical')).not.toBeInTheDocument()
  expect(screen.getByText('Carregando menu...')).toBeInTheDocument()
  await act(async () => finishProfile(response({ id: 'one', display_name: 'One' })))
  await screen.findByRole('link', { name: 'Home' })
  expect(screen.getByRole('main')).toBe(main)
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3))
  expect(within(main).getByRole('status')).toHaveTextContent('Carregando diário musical...')
  await act(async () => finishHistory(response({ items: [] })))
  await screen.findByText('Seu diário ainda está em branco')
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
  expect(fetch).toHaveBeenCalledTimes(3)
})

it('never flashes the diary or menu skeleton before showing login to an anonymous visitor', async () => {
  render(
    <LayoutContent>
      <Home />
    </LayoutContent>,
    { wrapper: createWrapper(client) }
  )
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
  expect(screen.queryByText('Seu diário musical')).not.toBeInTheDocument()
  expect(screen.queryByText('Music Diary')).not.toBeInTheDocument()
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
  expect(screen.queryByRole('banner')).not.toBeInTheDocument()
  await act(async () => finishSession(response({ authenticated: false })))
  await screen.findByRole('button', { name: 'Entrar' })
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
  expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  expect(screen.queryByRole('banner')).not.toBeInTheDocument()
  expect(screen.queryByRole('main')).not.toBeInTheDocument()
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('keeps the profile skeleton in the same layout while session verification and the header finish loading', async () => {
  render(
    <LayoutContent>
      <Profile />
    </LayoutContent>,
    { wrapper: createWrapper(client) }
  )
  const main = screen.getByRole('main')
  const profileSkeleton = within(main).getByRole('status')

  expect(screen.getAllByRole('status')).toEqual([profileSkeleton])
  expect(profileSkeleton).toHaveTextContent('Carregando perfil...')
  expect(screen.queryByText('Carregando menu...')).not.toBeInTheDocument()
  expect(screen.queryByText('Verificando sua sessão...')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Sair' })).not.toBeInTheDocument()
  await act(async () => finishSession(response({ authenticated: true, identity: 'one' })))
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
  expect(screen.getByRole('main')).toBe(main)
  expect(within(main).getAllByRole('status')).toEqual([profileSkeleton])
  await act(async () => finishProfile(response({ id: 'one', display_name: 'One' })))
  await screen.findByRole('button', { name: 'Sair' })
  expect(screen.getByRole('main')).toBe(main)
  expect(screen.getByRole('link', { name: 'Perfil' })).toBeInTheDocument()
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
})
