import { afterEach, expect, it, vi } from 'vitest'
import request from 'supertest'
import axios from 'axios'
import jwt from 'jsonwebtoken'
import { SessionService, sessionService } from '../SessionService'
import { authService } from '../../services/AuthService'
import { env } from '../../config/env'
import { SESSION_TTL_MS } from '../cookie'
import { HttpError } from '../../http/errors'
import { createApp } from '../../app'

const tokens = { access_token: 'access', refresh_token: 'refresh', expires_in: 3600 }

afterEach(() => vi.restoreAllMocks())

it('separates session lifetime from access token expiry and does not expose tokens in the cookie', async () => {
  const service = new SessionService()
  const cookie = service.create(tokens)

  expect(jwt.decode(cookie)).not.toHaveProperty('access_token')
  const now = Date.now()
  const refresh = vi
    .spyOn(authService, 'refreshAccessToken')
    .mockResolvedValue({ access_token: 'new', expires_in: 3600 })

  vi.spyOn(Date, 'now').mockReturnValue(now + 3601_000)
  expect(await service.accessToken(cookie)).toBe('new')
  expect(refresh).toHaveBeenCalledWith('refresh')
  expect(service.inspect(cookie).authenticated).toBe(true)
})

it('coordinates concurrent refreshes and persists rotated refresh tokens', async () => {
  const service = new SessionService()
  const cookie = service.create({ ...tokens, expires_in: 0 })
  const refresh = vi
    .spyOn(authService, 'refreshAccessToken')
    .mockResolvedValueOnce({ access_token: 'new', refresh_token: 'rotated', expires_in: 3600 })
    .mockResolvedValue({ access_token: 'later', expires_in: 3600 })

  expect(
    await Promise.all([
      service.accessToken(cookie),
      service.accessToken(cookie),
      service.accessToken(cookie)
    ])
  ).toEqual(['new', 'new', 'new'])
  expect(refresh).toHaveBeenCalledTimes(1)
  await service.accessToken(cookie, true)
  expect(refresh).toHaveBeenLastCalledWith('rotated')
  await service.accessToken(cookie, true)
  expect(refresh).toHaveBeenLastCalledWith('rotated')
})

it('rejects expired sessions without contacting Spotify', async () => {
  const service = new SessionService()
  const now = Date.now()
  const cookie = service.create(tokens)
  const refresh = vi.spyOn(authService, 'refreshAccessToken')

  vi.spyOn(Date, 'now').mockReturnValue(now + SESSION_TTL_MS + 1000)
  expect(service.inspect(cookie).authenticated).toBe(false)
  await expect(service.accessToken(cookie)).rejects.toMatchObject({ status: 401 })
  expect(refresh).not.toHaveBeenCalled()
})

it('revokes on invalid refresh but retains sessions on transient errors', async () => {
  const service = new SessionService()
  const cookie = service.create({ ...tokens, expires_in: 0 })
  const refresh = vi
    .spyOn(authService, 'refreshAccessToken')
    .mockRejectedValueOnce(new HttpError(502, 'spotify_unavailable'))
    .mockRejectedValueOnce(new HttpError(401, 'unauthorized'))

  await expect(service.accessToken(cookie)).rejects.toMatchObject({ status: 502 })
  expect(service.inspect(cookie).authenticated).toBe(true)
  await expect(service.accessToken(cookie)).rejects.toMatchObject({ status: 401 })
  expect(service.inspect(cookie).authenticated).toBe(false)
  await expect(service.accessToken(cookie)).rejects.toMatchObject({ status: 401 })
  expect(refresh).toHaveBeenCalledTimes(2)
})

it('cannot resurrect a session after logout during renewal', async () => {
  const service = new SessionService()
  const cookie = service.create({ ...tokens, expires_in: 0 })
  let finish!: (value: { access_token: string; expires_in: number }) => void

  vi.spyOn(authService, 'refreshAccessToken').mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve
      })
  )
  const pending = service.accessToken(cookie)

  service.revoke(cookie)
  finish({ access_token: 'late', expires_in: 3600 })
  await expect(pending).rejects.toMatchObject({ status: 401 })
  expect(service.inspect(cookie).authenticated).toBe(false)
})

it('discovers anonymous sessions with 200 and no upstream call', async () => {
  const get = vi.spyOn(axios, 'get')
  const response = await request(createApp()).get('/auth/session')

  expect(response.status).toBe(200)
  expect(response.body).toEqual({ authenticated: false })
  expect(response.headers['cache-control']).toBe('no-store')
  expect(get).not.toHaveBeenCalled()
})

it('revokes cookies on logout and rejects their reuse', async () => {
  const cookie = sessionService.create(tokens)
  const header = `${env.COOKIE_NAME}=${cookie}`

  expect(
    (await request(createApp()).get('/auth/session').set('Cookie', header)).body.authenticated
  ).toBe(true)
  const response = await request(createApp()).post('/auth/logout').set('Cookie', header)

  expect(response.headers['set-cookie'][0]).toContain('HttpOnly')
  expect(response.headers['set-cookie'][0]).toContain('Expires=Thu, 01 Jan 1970')
  expect((await request(createApp()).get('/auth/session').set('Cookie', header)).body).toEqual({
    authenticated: false
  })
})

it('renews before a playlist POST and sends that POST only once', async () => {
  const cookie = sessionService.create({ ...tokens, expires_in: 0 })
  const refresh = vi
    .spyOn(authService, 'refreshAccessToken')
    .mockResolvedValue({ access_token: 'renewed', expires_in: 3600 })

  const get = vi.spyOn(axios, 'get')
  const post = vi.spyOn(axios, 'post').mockResolvedValue({ data: { id: 'playlist' } })
  const response = await request(createApp())
    .post('/api/playlists')
    .set('Cookie', `${env.COOKIE_NAME}=${cookie}`)
    .send({ name: 'Study' })

  expect(response.status).toBe(201)
  expect(refresh).toHaveBeenCalledTimes(1)
  expect(get).not.toHaveBeenCalled()
  expect(post).toHaveBeenCalledTimes(1)
  expect(post).toHaveBeenCalledWith(
    'https://api.spotify.com/v1/me/playlists',
    expect.any(Object),
    expect.objectContaining({ headers: { Authorization: 'Bearer renewed' } })
  )
})

it('clears the session cookie after invalid_grant, with no retry loop', async () => {
  const cookie = sessionService.create({ ...tokens, expires_in: 0 })
  const { AxiosError, AxiosHeaders } = await import('axios')
  const config = { headers: new AxiosHeaders() }
  const refresh = vi
    .spyOn(authService, 'refreshAccessToken')
    .mockRejectedValue(
      new AxiosError(
        'invalid',
        '',
        config,
        {},
        { status: 400, statusText: '', config, headers: {}, data: { error: 'invalid_grant' } }
      )
    )
  const header = `${env.COOKIE_NAME}=${cookie}`
  const response = await request(createApp()).get('/api/me').set('Cookie', header)

  expect(response.status).toBe(401)
  expect(response.headers['set-cookie'][0]).toContain('Expires=Thu, 01 Jan 1970')
  expect(
    (await request(createApp()).get('/auth/session').set('Cookie', header)).body.authenticated
  ).toBe(false)
  expect(refresh).toHaveBeenCalledTimes(1)
})

it('clears production session cookies with the same cross-site and secure attributes', async () => {
  vi.stubEnv('NODE_ENV', 'production')

  try {
    const cookie = sessionService.create(tokens)
    const response = await request(createApp())
      .post('/auth/logout')
      .set('Cookie', `${env.COOKIE_NAME}=${cookie}`)
    const cleared = response.headers['set-cookie'][0]

    expect(cleared).toContain('HttpOnly')
    expect(cleared).toContain('Secure')
    expect(cleared).toContain('SameSite=None')
    expect(cleared).toContain('Path=/')
  } finally {
    vi.unstubAllEnvs()
  }
})
