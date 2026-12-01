import { afterEach, describe, expect, it, vi } from 'vitest'
import { AxiosError, AxiosHeaders } from 'axios'
import { logError } from '../logError'

afterEach(() => vi.restoreAllMocks())

describe('safe error logging', () => {
  it('logs only the operation, internal code and upstream HTTP status', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const config = {
      headers: new AxiosHeaders({
        Authorization: 'Bearer secret-access-token',
        Cookie: 'secret-session'
      }),
      auth: { username: 'client', password: 'secret-client-secret' },
      data: 'refresh_token=secret-refresh-token'
    }
    const error = new AxiosError(
      'secret-provider-message',
      'SECRET_PROVIDER_CODE',
      config,
      {
        rawRequest: 'secret-request'
      },
      {
        status: 403,
        statusText: 'Forbidden',
        headers: {},
        config,
        data: { access_token: 'secret-response-token' }
      }
    )

    logError('spotify.profile', 'spotify_forbidden', error)

    expect(spy.mock.calls).toEqual([
      [{ operation: 'spotify.profile', code: 'spotify_forbidden', status: 403 }]
    ])
    expect(JSON.stringify(spy.mock.calls)).not.toContain('secret-')
  })

  it.each([new Error('secret-error-message'), { token: 'secret-token' }, null])(
    'does not expose arbitrary error content',
    (error) => {
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {})

      logError('auth.callback', 'authentication_failed', error)
      expect(spy.mock.calls).toEqual([
        [{ operation: 'auth.callback', code: 'authentication_failed' }]
      ])
    }
  )
})
