import { afterEach, expect, it, vi } from 'vitest'
import request from 'supertest'
import axios, { AxiosError, AxiosHeaders } from 'axios'
import { createApp } from '../../app'
import { sessionService } from '../../session/SessionService'
import { env } from '../../config/env'

const cookie = () =>
  `${env.COOKIE_NAME}=${sessionService.create({
    access_token: 'access',
    refresh_token: 'refresh',
    expires_in: 3600
  })}`

afterEach(() => vi.restoreAllMocks())

it('requires a session before accessing listening history', async () => {
  const get = vi.spyOn(axios, 'get')
  const response = await request(createApp()).get('/api/recently-played')

  expect(response.status).toBe(401)
  expect(get).not.toHaveBeenCalled()
})

it('requests up to 50 events once and preserves repeated tracks', async () => {
  const track = { id: 'same', type: 'track', name: 'Repeated song' }
  const history = {
    items: [
      { played_at: '2026-12-10T12:00:00Z', track },
      { played_at: '2026-12-10T11:00:00Z', track }
    ],
    next: 'unused-cursor'
  }
  const get = vi.spyOn(axios, 'get').mockResolvedValue({ data: history })
  const response = await request(createApp()).get('/api/recently-played').set('Cookie', cookie())

  expect(response.status).toBe(200)
  expect(response.body).toEqual(history)
  expect(response.headers['cache-control']).toBe('no-store')
  expect(get).toHaveBeenCalledExactlyOnceWith(
    'https://api.spotify.com/v1/me/player/recently-played?limit=50',
    { headers: { Authorization: 'Bearer access' }, timeout: 10000 }
  )
})

it('returns an empty history as a successful response', async () => {
  vi.spyOn(axios, 'get').mockResolvedValue({ data: { items: [] } })
  const response = await request(createApp()).get('/api/recently-played').set('Cookie', cookie())

  expect(response.status).toBe(200)
  expect(response.body).toEqual({ items: [] })
})

it.each([
  {
    status: 403,
    data: { error: { message: 'Insufficient client scope' } },
    expected: 403,
    code: 'spotify_history_permission_required'
  },
  {
    status: 403,
    data: 'Insufficient client scope',
    expected: 403,
    code: 'spotify_history_permission_required'
  },
  {
    status: 403,
    data: 'Active premium subscription required for the owner of the app.',
    expected: 403,
    code: 'spotify_owner_premium_required'
  },
  {
    status: 403,
    data: { error: { message: 'User not registered in the app' } },
    expected: 403,
    code: 'spotify_forbidden'
  },
  { status: 401, data: {}, expected: 401, code: 'unauthorized' },
  { status: 429, data: {}, expected: 429, code: 'spotify_rate_limited' },
  { status: 500, data: {}, expected: 502, code: 'spotify_unavailable' }
])(
  'handles $code without exposing upstream data or retrying',
  async ({ status, data, expected, code }) => {
    const config = { headers: new AxiosHeaders() }
    const get = vi.spyOn(axios, 'get').mockRejectedValue(
      new AxiosError(
        'private message',
        '',
        config,
        {},
        {
          status,
          statusText: '',
          config,
          headers: { 'retry-after': '60' },
          data
        }
      )
    )
    const header = cookie()
    const response = await request(createApp()).get('/api/recently-played').set('Cookie', header)

    expect(response.status).toBe(expected)
    expect(response.body).toEqual({ error: code })
    expect(get).toHaveBeenCalledTimes(1)
    expect(
      (await request(createApp()).get('/auth/session').set('Cookie', header)).body.authenticated
    ).toBe(status !== 401)

    if (status === 429) {
      expect(response.headers['retry-after']).toBe('60')
    }
  }
)

it.each(['ERR_NETWORK', 'ECONNABORTED'])(
  'handles %s using the shared HTTP failure contract',
  async (code) => {
    vi.spyOn(axios, 'get').mockRejectedValue(new AxiosError('private failure', code))
    const response = await request(createApp()).get('/api/recently-played').set('Cookie', cookie())

    expect(response.status).toBe(code === 'ECONNABORTED' ? 504 : 502)
    expect(response.body.error).toBe(
      code === 'ECONNABORTED' ? 'spotify_timeout' : 'spotify_unavailable'
    )
  }
)
