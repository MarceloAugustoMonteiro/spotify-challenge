import { sessionService } from '../../session/SessionService'
import { afterEach, describe, expect, it, vi } from 'vitest'
import request from 'supertest'
import axios, { AxiosError, AxiosHeaders } from 'axios'
import { createApp } from '../../app'
import { env } from '../../config/env'

const cookie = () =>
  `${env.COOKIE_NAME}=${sessionService.create({ access_token: 'access', refresh_token: 'refresh', expires_in: 3600 })}`

afterEach(() => vi.restoreAllMocks())

describe('API input boundaries', () => {
  it.each([
    'limit=0',
    'limit=51',
    'limit=-1',
    'limit=abc',
    'limit=2.5',
    'limit=1&limit=2',
    'offset=-1',
    'offset=9007199254740992',
    'time_range=invalid'
  ])('rejects top artist query %s without contacting Spotify', async (query) => {
    const upstream = vi.spyOn(axios, 'get')
    const response = await request(createApp())
      .get(`/api/top-artists?${query}`)
      .set('Cookie', cookie())

    expect(response.status).toBe(400)
    expect(response.body).toEqual({ error: 'invalid_input' })
    expect(upstream).not.toHaveBeenCalled()
  })
  it.each([
    {},
    { name: '   ' },
    { name: 42 },
    { name: 'valid', isPublic: 'false' },
    { name: 'x'.repeat(101) },
    { name: 'valid', description: [] }
  ])('rejects invalid playlist body %j', async (body) => {
    const get = vi.spyOn(axios, 'get')
    const post = vi.spyOn(axios, 'post')
    const response = await request(createApp())
      .post('/api/playlists')
      .set('Cookie', cookie())
      .send(body)

    expect(response.status).toBe(400)
    expect(get).not.toHaveBeenCalled()
    expect(post).not.toHaveBeenCalled()
  })
  it.each([
    '/api/artists/bad_id',
    '/api/artists/abc/albums?include_groups=bad',
    '/api/playlists?offset=no'
  ])('rejects invalid parameters in %s', async (path) => {
    const get = vi.spyOn(axios, 'get')

    expect((await request(createApp()).get(path).set('Cookie', cookie())).status).toBe(400)
    expect(get).not.toHaveBeenCalled()
  })
  it.each([false, true, undefined])(
    'creates a playlist with isPublic=%s without fetching the profile',
    async (isPublic) => {
      const get = vi.spyOn(axios, 'get')
      const playlist = {
        id: 'playlist123',
        name: 'Study',
        description: 'Study music',
        public: isPublic ?? false
      }
      const post = vi.spyOn(axios, 'post').mockResolvedValue({ data: playlist })
      const response = await request(createApp())
        .post('/api/playlists')
        .set('Cookie', cookie())
        .send({ name: '  Study  ', description: 'Study music', isPublic })

      expect(response.status).toBe(201)
      expect(response.body).toEqual(playlist)
      expect(get).not.toHaveBeenCalled()
      expect(post).toHaveBeenCalledExactlyOnceWith(
        'https://api.spotify.com/v1/me/playlists',
        { name: 'Study', description: 'Study music', public: isPublic ?? false },
        { headers: { Authorization: 'Bearer access' }, timeout: 10000 }
      )
    }
  )
  it('handles malformed JSON with a safe error body', async () => {
    const response = await request(createApp())
      .post('/api/playlists')
      .set('Cookie', cookie())
      .set('Content-Type', 'application/json')
      .send('{"secret":')

    expect(response.status).toBe(400)
    expect(response.body).toEqual({ error: 'invalid_input' })
  })
})

describe('Spotify failure contract', () => {
  it.each([
    [401, undefined, 'unauthorized', 401],
    [403, undefined, 'spotify_forbidden', 403],
    [404, undefined, 'spotify_not_found', 404],
    [429, undefined, 'spotify_rate_limited', 429],
    [500, undefined, 'spotify_unavailable', 502],
    [undefined, 'ERR_NETWORK', 'spotify_unavailable', 502],
    [undefined, 'ECONNABORTED', 'spotify_timeout', 504]
  ])(
    'maps upstream status %s/code %s without erasing the session',
    async (status, code, expectedCode, expectedStatus) => {
      const config = { headers: new AxiosHeaders() }
      const error = new AxiosError(
        'secret upstream details',
        code,
        config,
        {},
        status
          ? { status, statusText: '', headers: { 'retry-after': '60' }, config, data: 'secret' }
          : undefined
      )
      const get = vi.spyOn(axios, 'get').mockRejectedValue(error)
      const response = await request(createApp()).get('/api/me').set('Cookie', cookie())

      expect(response.status).toBe(expectedStatus)
      expect(response.body).toEqual({ error: expectedCode })

      if (status === 401) {
        expect(response.headers['set-cookie']).toBeDefined()
      } else {
        expect(response.headers['set-cookie']).toBeUndefined()
      }

      expect(get).toHaveBeenCalledTimes(1)
      expect(get).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ timeout: 10000 })
      )

      if (status === 429) {
        expect(response.headers['retry-after']).toBe('60')
      }
    }
  )
  it('returns forbidden for a blocked mutation without retrying the POST', async () => {
    const get = vi.spyOn(axios, 'get')
    const config = { headers: new AxiosHeaders() }
    const post = vi.spyOn(axios, 'post').mockRejectedValue(
      new AxiosError(
        'blocked',
        '',
        config,
        {},
        {
          status: 403,
          statusText: '',
          config,
          headers: {},
          data: 'Active premium subscription required for the owner of the app.'
        }
      )
    )
    const response = await request(createApp())
      .post('/api/playlists')
      .set('Cookie', cookie())
      .send({ name: 'Study' })

    expect(response.body).toEqual({ error: 'spotify_owner_premium_required' })
    expect(response.status).toBe(403)
    expect(get).not.toHaveBeenCalled()
    expect(post).toHaveBeenCalledTimes(1)
  })
})
