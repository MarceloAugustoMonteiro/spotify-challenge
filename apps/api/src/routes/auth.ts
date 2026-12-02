import { Router } from 'express'
import { authService } from '../services/AuthService'
import { oauthStateService, OAUTH_STATE_TTL_MS } from '../services/OAuthStateService'
import { logError } from '../utils/logError'
import { env } from '../config/env'
import { classifyError, errorHandler } from '../http/errors'
import { sessionService } from '../session/SessionService'
import { sessionCookieOptions, clearSessionCookie, SESSION_TTL_MS } from '../session/cookie'

const COOKIE_NAME = env.COOKIE_NAME
const CORS_ORIGIN = env.CORS_ORIGIN
const STATE_COOKIE_NAME = `${COOKIE_NAME}_oauth_state`

const stateCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/auth/callback'
}

export const authRouter = Router()

authRouter.get('/login', (_req, res) => {
  try {
    const state = oauthStateService.create()

    res.cookie(STATE_COOKIE_NAME, state, { ...stateCookieOptions, maxAge: OAUTH_STATE_TTL_MS })
    res.redirect(authService.generateAuthorizationUrl(state))
  } catch (error) {
    logError('auth.login', 'login_unavailable', error)
    res.status(503).json({ error: 'login_unavailable' })
  }
})

authRouter.get('/callback', async (req, res, next) => {
  res.clearCookie(STATE_COOKIE_NAME, stateCookieOptions)

  if (!oauthStateService.consume(req.query.state, req.cookies?.[STATE_COOKIE_NAME])) {
    return res.status(400).json({ error: 'invalid_oauth_state' })
  }

  if (req.query.error !== undefined) {
    return res.status(400).json({
      error: req.query.error === 'access_denied' ? 'authorization_denied' : 'authorization_failed'
    })
  }

  try {
    const code = req.query.code

    if (typeof code !== 'string' || !code) {
      return res.status(400).json({ error: 'missing_code' })
    }

    const spotifyTokens = await authService.exchangeCodeForToken(code)

    const cookie = sessionService.create(spotifyTokens)

    res.cookie(COOKIE_NAME, cookie, { ...sessionCookieOptions(), maxAge: SESSION_TTL_MS })

    res.redirect(CORS_ORIGIN)
  } catch (error) {
    next(error)
  }
})

authRouter.get('/session', (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  const session = sessionService.inspect(req.cookies?.[COOKIE_NAME])

  if (!session.authenticated && req.cookies?.[COOKIE_NAME]) {
    clearSessionCookie(res)
  }

  res.json(session)
})

authRouter.post('/refresh', async (req, res, next) => {
  try {
    await sessionService.accessToken(req.cookies?.[COOKIE_NAME], true)
    res.json({ ok: true })
  } catch (error) {
    if (classifyError(error).status === 401) {
      clearSessionCookie(res)
    }

    next(error)
  }
})

authRouter.post('/logout', (req, res) => {
  sessionService.revoke(req.cookies?.[COOKIE_NAME])
  clearSessionCookie(res)
  res.json({ ok: true, message: 'Logged out successfully' })
})

authRouter.use(errorHandler)
