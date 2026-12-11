import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { render } from '../../test-utils'
import Home from '../page'

describe('Login error feedback', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('explains the owner Premium restriction returned by the API', async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({ error: 'spotify_owner_premium_required' })
    } as Response)

    render(<Home />)

    const alert = await screen.findByRole('alert')

    expect(alert).toHaveTextContent('Acesso ao Spotify bloqueado')
    expect(alert).toHaveTextContent(
      'responsável por este aplicativo não possui uma assinatura Spotify Premium ativa'
    )
    expect(alert).toHaveTextContent('o Premium dos visitantes não libera o acesso')
    expect(screen.queryByRole('button', { name: 'Entrar' })).not.toBeInTheDocument()
    expect(
      screen.queryByText('Entre com sua conta Spotify clicando no botão abaixo')
    ).not.toBeInTheDocument()
  })

  it.each([[401, 'unauthorized']])(
    'does not show a Premium warning for unrelated errors (%s)',
    async (status, error) => {
      vi.mocked(fetch).mockResolvedValue({
        ok: false,
        status,
        json: async () => ({ error })
      } as Response)

      render(<Home />)

      await screen.findByRole('button', { name: 'Entrar' })
      expect(
        screen.getByText('Entre com sua conta Spotify clicando no botão abaixo')
      ).toBeInTheDocument()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    }
  )
})

it('offers recovery instead of login when session verification fails', async () => {
  vi.mocked(fetch).mockResolvedValueOnce({ ok: false, status: 502 } as Response)
  render(<Home />)
  expect(await screen.findByRole('alert')).toHaveTextContent('Verificação de sessão indisponível')
  expect(screen.queryByRole('button', { name: 'Entrar' })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeEnabled()
})

it('respects Retry-After on a rate limit response', async () => {
  vi.mocked(fetch).mockResolvedValueOnce({
    ok: false,
    status: 429,
    json: async () => ({ error: 'spotify_rate_limited' }),
    headers: new Headers({ 'Retry-After': '60' })
  } as Response)
  render(<Home />)
  expect(await screen.findByRole('alert')).toHaveTextContent('limite de consultas')
  expect(screen.getByRole('button', { name: /Tentar novamente em/ })).toBeDisabled()
  expect(screen.queryByRole('button', { name: 'Entrar' })).not.toBeInTheDocument()
})

it('can recover session verification without navigating to login', async () => {
  const { default: userEvent } = await import('@testing-library/user-event')

  vi.mocked(fetch).mockReset()
  vi.mocked(fetch)
    .mockResolvedValueOnce({ ok: false, status: 504 } as Response)
    .mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ authenticated: true, identity: 'one' })
    } as Response)
    .mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ id: 'user', display_name: 'User' })
    } as Response)
    .mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ items: [] })
    } as Response)
  render(<Home />)
  await userEvent.click(await screen.findByRole('button', { name: 'Tentar novamente' }))
  const { waitFor } = await import('@testing-library/react')

  await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  expect(screen.queryByRole('button', { name: 'Entrar' })).not.toBeInTheDocument()
  await screen.findByText('Seu diário ainda está em branco')
  expect(fetch).toHaveBeenCalledTimes(4)
})
