import { afterEach, expect, it, vi } from 'vitest'
import request from 'supertest'
import axios, { AxiosError, AxiosHeaders } from 'axios'
import { createApp } from '../../app'
import { env } from '../../config/env'
import { sessionService } from '../../session/SessionService'
import { authService } from '../../services/AuthService'

const cookie = (expires_in = 3600) =>
  `${env.COOKIE_NAME}=${sessionService.create({ access_token: 'access', refresh_token: 'refresh', expires_in })}`

afterEach(() => vi.restoreAllMocks())

it('rejects removal without a session before contacting Spotify', async () => {
  const upstream = vi.spyOn(axios, 'delete')
  const response = await request(createApp()).delete('/api/playlists/abc123')

  expect(response.status).toBe(401)
  expect(upstream).not.toHaveBeenCalled()
})

it.each(['bad_id', 'spotify%3Aplaylist%3Aabc', 'a'.repeat(65)])(
  'rejects an invalid playlist ID: %s',
  async (id) => {
    const upstream = vi.spyOn(axios, 'delete')
    const response = await request(createApp())
      .delete(`/api/playlists/${id}`)
      .set('Cookie', cookie())

    expect(response.status).toBe(400)
    expect(response.body).toEqual({ error: 'invalid_input' })
    expect(upstream).not.toHaveBeenCalled()
  }
)

it('removes only the authenticated user’s library item through the current Spotify endpoint', async () => {
  const upstream = vi.spyOn(axios, 'delete').mockResolvedValue({ status: 200 })
  const response = await request(createApp())
    .delete('/api/playlists/abc123')
    .set('Cookie', cookie())

  expect(response.status).toBe(204)
  expect(response.text).toBe('')
  expect(upstream).toHaveBeenCalledExactlyOnceWith('https://api.spotify.com/v1/me/library', {
    headers: { Authorization: 'Bearer access' },
    params: { uris: 'spotify:playlist:abc123' },
    timeout: 10000
  })
})

it('renews an expired token before sending exactly one DELETE', async () => {
  const refresh = vi.spyOn(authService, 'refreshAccessToken').mockResolvedValue({
    access_token: 'renewed',
    expires_in: 3600
  })
  const upstream = vi.spyOn(axios, 'delete').mockResolvedValue({ status: 200 })
  const response = await request(createApp())
    .delete('/api/playlists/abc123')
    .set('Cookie', cookie(0))

  expect(response.status).toBe(204)
  expect(refresh).toHaveBeenCalledTimes(1)
  expect(upstream).toHaveBeenCalledTimes(1)
  expect(upstream).toHaveBeenCalledWith(
    expect.any(String),
    expect.objectContaining({
      headers: { Authorization: 'Bearer renewed' }
    })
  )
})

it.each([
  [401, undefined, 'unauthorized', 401],
  [403, undefined, 'spotify_forbidden', 403],
  [429, undefined, 'spotify_rate_limited', 429],
  [500, undefined, 'spotify_unavailable', 502],
  [undefined, 'ECONNABORTED', 'spotify_timeout', 504]
])(
  'handles upstream %s/%s without repeating the removal',
  async (status, code, error, expected) => {
    const config = { headers: new AxiosHeaders() }
    const upstream = vi.spyOn(axios, 'delete').mockRejectedValue(
      new AxiosError(
        'sensitive upstream message',
        code,
        config,
        {},
        status
          ? {
              status,
              statusText: '',
              config,
              headers: { 'retry-after': '60' },
              data: 'sensitive'
            }
          : undefined
      )
    )
    const header = cookie()
    const response = await request(createApp())
      .delete('/api/playlists/abc123')
      .set('Cookie', header)

    expect(response.status).toBe(expected)
    expect(response.body).toEqual({ error })
    expect(upstream).toHaveBeenCalledTimes(1)
    expect(
      (await request(createApp()).get('/auth/session').set('Cookie', header)).body.authenticated
    ).toBe(status !== 401)

    if (status === 429) {
      expect(response.headers['retry-after']).toBe('60')
    }
  }
)
