import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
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
    expect(alert).toHaveTextContent('responsável por este aplicativo não possui uma assinatura Spotify Premium ativa')
    expect(alert).toHaveTextContent('o Premium dos visitantes não libera o acesso')
    expect(screen.queryByRole('button', { name: 'Entrar' })).not.toBeInTheDocument()
    expect(screen.queryByText('Entre com sua conta Spotify clicando no botão abaixo')).not.toBeInTheDocument()
  })

  it.each([
    [401, 'unauthorized'],
    [403, 'spotify_forbidden']
  ])('does not show a Premium warning for unrelated errors (%s)', async (status, error) => {
    vi.mocked(fetch).mockResolvedValue({
      ok: false,
      status,
      json: async () => ({ error })
    } as Response)

    render(<Home />)

    await screen.findByRole('button', { name: 'Entrar' })
    expect(screen.getByText('Entre com sua conta Spotify clicando no botão abaixo')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
