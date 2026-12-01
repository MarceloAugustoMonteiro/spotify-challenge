import { afterEach, expect, it, vi } from 'vitest'
import express from 'express'
import cookieParser from 'cookie-parser'
import request from 'supertest'

afterEach(() => vi.unstubAllEnvs())

it('sets and clears the OAuth cookie with matching protected attributes in production', async () => {
  vi.stubEnv('NODE_ENV', 'production')
  vi.stubEnv('JWT_SECRET', 'a'.repeat(32))
  const { authRouter } = await import('../auth')
  const app = express()

  app.use(cookieParser())
  app.use('/auth', authRouter)
  const login = await request(app).get('/auth/login')
  const state = new URL(login.headers.location).searchParams.get('state')!
  const callback = await request(app)
    .get('/auth/callback')
    .set('Cookie', login.headers['set-cookie'][0].split(';')[0])
    .query({ state, error: 'access_denied' })

  expect(callback.body).toEqual({ error: 'authorization_denied' })
  for (const response of [login, callback]) {
    const cookie = response.headers['set-cookie'][0]

    expect(cookie).toContain('Secure')
    expect(cookie).toContain('HttpOnly')
    expect(cookie).toContain('SameSite=Lax')
    expect(cookie).toContain('Path=/auth/callback')
  }

  expect(callback.headers['set-cookie'][0]).toContain('Expires=Thu, 01 Jan 1970')
})
