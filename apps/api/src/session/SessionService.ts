import { randomBytes, createHash } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { env } from '../config/env'
import { authService } from '../services/AuthService'
import { HttpError, classifyError } from '../http/errors'
import { SESSION_TTL_MS } from './cookie'

interface Session {
  accessToken: string
  refreshToken: string
  accessExpiresAt: number
  expiresAt: number
  refresh?: Promise<string>
}

// Like OAuth attempts, sessions require a shared store before using multiple API instances.
export class SessionService {
  private sessions = new Map<string, Session>()

  create(tokens: { access_token: string; refresh_token: string; expires_in: number }): string {
    const now = Date.now()

    for (const [id, session] of this.sessions) {
      if (session.expiresAt <= now) {
        this.sessions.delete(id)
      }
    }

    if (this.sessions.size >= 1000) {
      throw new HttpError(503, 'session_capacity_reached')
    }

    const sid = randomBytes(32).toString('hex')

    this.sessions.set(sid, {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      accessExpiresAt: now + tokens.expires_in * 1000,
      expiresAt: now + SESSION_TTL_MS
    })

    return jwt.sign({ sid }, env.JWT_SECRET, {
      expiresIn: SESSION_TTL_MS / 1000,
      algorithm: 'HS256'
    })
  }

  private read(cookie: unknown): { id: string; session: Session } | undefined {
    if (typeof cookie !== 'string') {
      return
    }

    try {
      const payload = jwt.verify(cookie, env.JWT_SECRET, { algorithms: ['HS256'] })

      if (typeof payload === 'string' || typeof payload.sid !== 'string') {
        return
      }

      const session = this.sessions.get(payload.sid)

      if (!session) {
        return
      }

      if (session.expiresAt <= Date.now()) {
        this.sessions.delete(payload.sid)

        return
      }

      return { id: payload.sid, session }
    } catch {
      return
    }
  }

  inspect(cookie: unknown) {
    const found = this.read(cookie)

    return found
      ? {
          authenticated: true as const,
          identity: createHash('sha256').update(found.id).digest('hex'),
          expiresAt: found.session.expiresAt
        }
      : { authenticated: false as const }
  }

  revoke(cookie: unknown) {
    const found = this.read(cookie)

    if (found) {
      this.sessions.delete(found.id)
    }
  }

  async accessToken(cookie: unknown, force = false): Promise<string> {
    const found = this.read(cookie)

    if (!found) {
      throw new HttpError(401, 'unauthorized')
    }

    const { id, session } = found

    if (session.refresh) {
      return session.refresh
    }

    if (!force && session.accessExpiresAt > Date.now() + 60_000) {
      return session.accessToken
    }

    session.refresh = (async () => {
      try {
        const tokens = await authService.refreshAccessToken(session.refreshToken)

        if (this.sessions.get(id) !== session || session.expiresAt <= Date.now()) {
          throw new HttpError(401, 'unauthorized')
        }

        if (!tokens.access_token || !Number.isFinite(tokens.expires_in) || tokens.expires_in <= 0) {
          throw new HttpError(502, 'spotify_unavailable')
        }

        session.accessToken = tokens.access_token
        session.refreshToken = tokens.refresh_token ?? session.refreshToken
        session.accessExpiresAt = Date.now() + tokens.expires_in * 1000

        return session.accessToken
      } catch (error) {
        if (classifyError(error).status === 401) {
          this.sessions.delete(id)
        }

        throw error
      } finally {
        session.refresh = undefined
      }
    })()

    return session.refresh
  }
}

export const sessionService = new SessionService()
