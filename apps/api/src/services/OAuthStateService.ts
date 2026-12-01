import { randomBytes, timingSafeEqual } from 'node:crypto'

export const OAUTH_STATE_TTL_MS = 10 * 60 * 1000
const MAX_PENDING_ATTEMPTS = 1000

export class OAuthStateService {
  private readonly attempts = new Map<string, number>()

  create(): string {
    const now = Date.now()

    for (const [state, expiresAt] of this.attempts) {
      if (expiresAt <= now) {
        this.attempts.delete(state)
      }
    }

    if (this.attempts.size >= MAX_PENDING_ATTEMPTS) {
      throw new Error('oauth_attempt_capacity_reached')
    }

    const state = randomBytes(32).toString('hex')

    this.attempts.set(state, now + OAUTH_STATE_TTL_MS)

    return state
  }

  consume(state: unknown, browserState: unknown): boolean {
    if (
      typeof state !== 'string' ||
      typeof browserState !== 'string' ||
      !/^[a-f0-9]{64}$/.test(state) ||
      !/^[a-f0-9]{64}$/.test(browserState)
    ) {
      return false
    }

    if (!timingSafeEqual(Buffer.from(state, 'hex'), Buffer.from(browserState, 'hex'))) {
      return false
    }

    const expiresAt = this.attempts.get(state)

    this.attempts.delete(state)

    return expiresAt !== undefined && expiresAt > Date.now()
  }
}

export const oauthStateService = new OAuthStateService()
