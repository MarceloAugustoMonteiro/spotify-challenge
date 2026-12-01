import { afterEach, describe, expect, it, vi } from 'vitest'
import { OAuthStateService, OAUTH_STATE_TTL_MS } from '../OAuthStateService'

afterEach(() => vi.restoreAllMocks())

describe('OAuth attempt storage', () => {
  it('bounds pending attempts and reclaims expired entries', () => {
    const service = new OAuthStateService()
    const now = Date.now()

    for (let i = 0; i < 1000; i++) {
      service.create()
    }

    expect(() => service.create()).toThrow('oauth_attempt_capacity_reached')
    vi.spyOn(Date, 'now').mockReturnValue(now + OAUTH_STATE_TTL_MS + 10_000)
    const state = service.create()

    expect(service.consume(state, state)).toBe(true)
    expect(service.consume(state, state)).toBe(false)
  })
})
