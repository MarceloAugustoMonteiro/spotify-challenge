import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import express from 'express'
import request from 'supertest'
import cookieParser from 'cookie-parser'
import axios from 'axios'
import { axiosResponse } from '../../../test-utils'

vi.mock('axios')

import { authRouter } from '../auth'
import { OAUTH_STATE_TTL_MS } from '../../services/OAuthStateService'

const SPOTIFY_AUTH_URL = 'https://accounts.spotify.com/authorize'
const TEST_CLIENT_ID = 'test_client_id'
const TEST_CODE = 'test_authorization_code'
const FRONTEND_URL = 'http://127.0.0.1:3000'
const COOKIE_NAME = 'sp_session'

const createMockSpotifyTokenResponse = () => ({
  access_token: 'mock_access_token',
  refresh_token: 'mock_refresh_token',
  expires_in: 3600
})

const beginLogin = async (app: express.Application) => {
  const response = await request(app).get('/auth/login')
  const state = new URL(response.headers.location).searchParams.get('state')!
  const cookies = response.headers['set-cookie'] as unknown as string[]

  return { state, cookie: cookies[0].split(';')[0] }
}

const createTestApp = () => {
  const app = express()

  app.use(express.json())
  app.use(cookieParser())
  app.use('/auth', authRouter)

  return app
}

describe('Auth Routes', () => {
  let app: express.Application

  beforeEach(() => {
    app = createTestApp()
    vi.clearAllMocks()
  })

  afterEach(() => vi.restoreAllMocks())

  describe('GET /auth/login', () => {
    it('binds each login to a unique short-lived HttpOnly cookie', async () => {
      const first = await request(app).get('/auth/login')
      const second = await request(app).get('/auth/login')
      const state = new URL(first.headers.location).searchParams.get('state')!

      expect(state).toMatch(/^[a-f0-9]{64}$/)
      expect(new URL(second.headers.location).searchParams.get('state')).not.toBe(state)
      expect(first.headers['set-cookie'][0]).toContain(`${COOKIE_NAME}_oauth_state=${state}`)
      expect(first.headers['set-cookie'][0]).toContain('HttpOnly')
      expect(first.headers['set-cookie'][0]).toContain('SameSite=Lax')
      expect(first.headers['set-cookie'][0]).toContain('Path=/auth/callback')
      expect(first.headers['set-cookie'][0]).toContain(`Max-Age=${OAUTH_STATE_TTL_MS / 1000}`)
    })
    it('should redirect to Spotify authorization page', async () => {
      const response = await request(app).get('/auth/login')

      expect(response.status).toBe(302)
      expect(response.headers.location).toContain(SPOTIFY_AUTH_URL)
      expect(response.headers.location).toContain(`client_id=${TEST_CLIENT_ID}`)
      expect(response.headers.location).toContain('response_type=code')
      expect(response.headers.location).toContain('user-top-read')
    })

    it('should include all required scopes', async () => {
      const response = await request(app).get('/auth/login')

      const location = response.headers.location as string
      const requiredScopes = [
        'user-read-email',
        'user-read-private',
        'playlist-read-private',
        'playlist-modify-private',
        'playlist-modify-public',
        'user-top-read',
        'user-read-recently-played'
      ]

      requiredScopes.forEach((scope) => {
        expect(location).toContain(scope)
      })
    })
  })

  describe('GET /auth/callback', () => {
    it.each(['missing_state', 'missing_cookie', 'mismatched', 'unknown', 'expired', 'malformed'])(
      'rejects %s state before exchanging tokens',
      async (scenario) => {
        const attempt = await beginLogin(app)
        let state = attempt.state
        let cookie = attempt.cookie

        if (scenario === 'mismatched') {
          state = '0'.repeat(64)
        }

        if (scenario === 'unknown') {
          state = '1'.repeat(64)
          cookie = `${COOKIE_NAME}_oauth_state=${state}`
        }

        if (scenario === 'expired') {
          vi.spyOn(Date, 'now').mockReturnValue(Date.now() + OAUTH_STATE_TTL_MS + 1)
        }

        const callback = request(app).get('/auth/callback').query({ code: TEST_CODE })

        if (scenario !== 'missing_cookie') {
          callback.set('Cookie', cookie)
        }

        if (scenario !== 'missing_state') {
          callback.query({ state: scenario === 'malformed' ? [state, state] : state })
        }

        const response = await callback

        expect(response.status).toBe(400)
        expect(response.body).toEqual({ error: 'invalid_oauth_state' })
        expect(axios.post).not.toHaveBeenCalled()
        const cookies = response.headers['set-cookie'] as unknown as string[]

        expect(cookies.some((cookie) => cookie.startsWith(`${COOKIE_NAME}=`))).toBe(false)
      }
    )

    it('consumes a valid attempt before token exchange, even when the provider fails', async () => {
      const attempt = await beginLogin(app)

      vi.mocked(axios.post).mockRejectedValueOnce(new Error('Provider failure'))
      const callback = () =>
        request(app)
          .get('/auth/callback')
          .set('Cookie', attempt.cookie)
          .query({ state: attempt.state, code: TEST_CODE })

      expect((await callback()).status).toBe(500)
      const replay = await callback()

      expect(replay.body).toEqual({ error: 'invalid_oauth_state' })
      expect(axios.post).toHaveBeenCalledTimes(1)
    })

    it('rejects replay after a successful callback even if the old cookie is resent', async () => {
      const attempt = await beginLogin(app)

      vi.mocked(axios.post).mockResolvedValueOnce(axiosResponse(createMockSpotifyTokenResponse()))
      const callback = () =>
        request(app)
          .get('/auth/callback')
          .set('Cookie', attempt.cookie)
          .query({ state: attempt.state, code: TEST_CODE })

      expect((await callback()).status).toBe(302)
      expect((await callback()).body).toEqual({ error: 'invalid_oauth_state' })
      expect(axios.post).toHaveBeenCalledTimes(1)
    })

    it('accepts only one of two concurrent callbacks for the same attempt', async () => {
      const attempt = await beginLogin(app)

      vi.mocked(axios.post).mockResolvedValue(axiosResponse(createMockSpotifyTokenResponse()))
      const callback = () =>
        request(app)
          .get('/auth/callback')
          .set('Cookie', attempt.cookie)
          .query({ state: attempt.state, code: TEST_CODE })
      const responses = await Promise.all([callback(), callback()])

      expect(responses.map((response) => response.status).sort()).toEqual([302, 400])
      expect(axios.post).toHaveBeenCalledTimes(1)
    })

    it('handles denied authorization and consumes the attempt without issuing a session', async () => {
      const attempt = await beginLogin(app)
      const response = await request(app)
        .get('/auth/callback')
        .set('Cookie', attempt.cookie)
        .query({ state: attempt.state, error: 'access_denied' })

      expect(response.status).toBe(400)
      expect(response.body).toEqual({ error: 'authorization_denied' })
      expect(axios.post).not.toHaveBeenCalled()
      const replay = await request(app)
        .get('/auth/callback')
        .set('Cookie', attempt.cookie)
        .query({ state: attempt.state, code: TEST_CODE })

      expect(replay.body).toEqual({ error: 'invalid_oauth_state' })
    })
    it('should return 400 error when code is missing', async () => {
      const attempt = await beginLogin(app)
      const response = await request(app)
        .get('/auth/callback')
        .set('Cookie', attempt.cookie)
        .query({ state: attempt.state })

      expect(response.status).toBe(400)
      expect(response.body).toEqual({ error: 'missing_code' })
    })

    it('should process callback with valid code', async () => {
      vi.mocked(axios.post).mockResolvedValueOnce(axiosResponse(createMockSpotifyTokenResponse()))

      const attempt = await beginLogin(app)
      const response = await request(app)
        .get('/auth/callback')
        .set('Cookie', attempt.cookie)
        .query({ state: attempt.state })
        .query({ code: TEST_CODE })

      expect(response.status).toBe(302)
      expect(response.headers.location).toBe(FRONTEND_URL)
      expect(response.headers['set-cookie']).toBeDefined()

      const cookieHeader = Array.isArray(response.headers['set-cookie'])
        ? response.headers['set-cookie']
        : [response.headers['set-cookie'] as string]

      expect(cookieHeader.some((cookie) => cookie.startsWith(`${COOKIE_NAME}=`))).toBe(true)
      expect(cookieHeader[0]).toContain('HttpOnly')
    })

    it('should handle Spotify API errors during token exchange', async () => {
      vi.mocked(axios.post).mockRejectedValueOnce(new Error('Spotify API Error'))

      const attempt = await beginLogin(app)
      const response = await request(app)
        .get('/auth/callback')
        .set('Cookie', attempt.cookie)
        .query({ state: attempt.state })
        .query({ code: TEST_CODE })

      expect(response.status).toBe(500)
    })

    it('should handle invalid authorization code', async () => {
      vi.mocked(axios.post).mockRejectedValueOnce({
        response: {
          status: 400,
          data: { error: 'invalid_grant' }
        }
      })

      const attempt = await beginLogin(app)
      const response = await request(app)
        .get('/auth/callback')
        .set('Cookie', attempt.cookie)
        .query({ state: attempt.state })
        .query({ code: 'invalid_code' })

      expect(response.status).toBe(500)
    })
  })

  describe('POST /auth/logout', () => {
    it('should clear cookie and return success', async () => {
      const response = await request(app)
        .post('/auth/logout')
        .set('Cookie', [`${COOKIE_NAME}=test_token`])

      expect(response.status).toBe(200)
      expect(response.body).toEqual({
        ok: true,
        message: 'Logged out successfully'
      })

      const cookieHeader = Array.isArray(response.headers['set-cookie'])
        ? response.headers['set-cookie']
        : [response.headers['set-cookie'] as string]

      expect(cookieHeader.some((cookie) => cookie.startsWith(`${COOKIE_NAME}=`))).toBe(true)
      expect(cookieHeader[0]).toContain('HttpOnly')
    })

    it('should work even without cookie present', async () => {
      const response = await request(app).post('/auth/logout')

      expect(response.status).toBe(200)
      expect(response.body.ok).toBe(true)
    })
  })

  describe('POST /auth/refresh', () => {
    it('should return 401 when cookie is missing', async () => {
      const response = await request(app).post('/auth/refresh')

      expect(response.status).toBe(401)
      expect(response.body).toEqual({ error: 'unauthorized' })
    })

    it('should return 401 when JWT token is invalid', async () => {
      const response = await request(app)
        .post('/auth/refresh')
        .set('Cookie', [`${COOKIE_NAME}=invalid_token`])

      expect(response.status).toBe(401)
      expect(response.body).toEqual({ error: 'unauthorized' })
    })

    it('should return 401 when JWT token is malformed', async () => {
      const response = await request(app)
        .post('/auth/refresh')
        .set('Cookie', [`${COOKIE_NAME}=not.a.valid.jwt`])

      expect(response.status).toBe(401)
      expect(response.body).toEqual({ error: 'unauthorized' })
    })
  })
})
