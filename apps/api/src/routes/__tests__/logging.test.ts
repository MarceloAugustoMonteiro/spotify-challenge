import { afterEach, describe, expect, it, vi } from 'vitest'
import express from 'express'
import cookieParser from 'cookie-parser'
import request from 'supertest'
import axios, { AxiosError, AxiosHeaders } from 'axios'
import jwt from 'jsonwebtoken'
import { authRouter } from '../auth'
import { spotifyRouter } from '../spotify'

afterEach(() => vi.restoreAllMocks())

describe('credential protection in route error logs', () => {
  it.each([
    ['/api/me', 'spotify.profile', 'spotify_forbidden'],
    ['/api/top-artists', 'spotify.top_artists', 'unauthorized'],
    ['/api/artists/artist123', 'spotify.artist', 'unauthorized'],
    ['/api/artists/artist123/albums', 'spotify.albums', 'unauthorized'],
    ['/api/playlists', 'spotify.playlists', 'unauthorized'],
    ['create', 'spotify.create_playlist', 'create_failed'],
    ['/auth/refresh', 'auth.refresh', 'refresh_failed'],
    ['/auth/callback', 'auth.callback', 'authentication_failed']
  ])('does not leak credentials on %s', async (endpoint, operation, code) => {
    const app = express()
    app.use(express.json())
    app.use(cookieParser())
    app.use('/auth', authRouter)
    app.use('/api', spotifyRouter)
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const config = {
      headers: new AxiosHeaders({ Authorization: 'Bearer secret-access', Cookie: 'secret-cookie' }),
      data: 'refresh_token=secret-refresh&client_secret=secret-client'
    }
    const error = new AxiosError('secret-message', 'secret-code', config, {}, {
      status: 403, statusText: 'Forbidden', headers: {}, config, data: 'secret-response'
    })
    vi.spyOn(axios, 'get').mockRejectedValue(error)
    vi.spyOn(axios, 'post').mockRejectedValue(error)
    const token = jwt.sign({ access_token: 'secret-access', refresh_token: 'secret-refresh' }, process.env.JWT_SECRET!, { expiresIn: '1h' })
    const cookie = `${process.env.COOKIE_NAME}=${token}`

    if (endpoint === '/auth/callback') {
      const login = await request(app).get('/auth/login')
      await request(app).get(endpoint)
        .set('Cookie', login.headers['set-cookie'][0].split(';')[0])
        .query({ code: 'secret-authorization-code', state: new URL(login.headers.location).searchParams.get('state') })
    } else if (endpoint === 'create' || endpoint === '/auth/refresh') {
      await request(app).post(endpoint === 'create' ? '/api/playlists' : endpoint)
        .set('Cookie', cookie).send({ name: 'Playlist' })
    } else {
      await request(app).get(endpoint).set('Cookie', cookie)
    }

    expect(spy.mock.calls).toEqual([[{ operation, code, status: 403 }]])
    expect(JSON.stringify(spy.mock.calls)).not.toContain('secret-')
  })
})
