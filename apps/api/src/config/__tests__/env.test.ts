import { expect, it } from 'vitest'
import { parseEnv } from '../env'
const valid = {
  SPOTIFY_CLIENT_ID: 'client',
  SPOTIFY_CLIENT_SECRET: 'secret',
  SPOTIFY_REDIRECT_URI: 'http://127.0.0.1:3001/auth/callback',
  JWT_SECRET: 'a'.repeat(32)
}

it('validates required settings without echoing secret values', () => {
  expect(() => parseEnv({ ...valid, SPOTIFY_CLIENT_SECRET: undefined })).toThrow(
    'SPOTIFY_CLIENT_SECRET'
  )
  expect(() => parseEnv({ ...valid, SPOTIFY_REDIRECT_URI: 'secret-invalid-url' })).toThrow(
    'Invalid environment variables: SPOTIFY_REDIRECT_URI'
  )
  expect(() => parseEnv({ ...valid, PORT: '0' })).toThrow('PORT')
  expect(() => parseEnv({ ...valid, JWT_SECRET: 'short', NODE_ENV: 'production' })).toThrow(
    'JWT_SECRET'
  )
  expect(parseEnv(valid).PORT).toBe(3001)
})
