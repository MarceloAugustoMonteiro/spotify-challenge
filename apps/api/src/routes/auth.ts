import { Router } from 'express'
import { authService } from '../services/AuthService'
import { oauthStateService, OAUTH_STATE_TTL_MS } from '../services/OAuthStateService'
import { logError } from '../utils/logError'

const COOKIE_NAME = process.env.COOKIE_NAME ?? 'sp_session'
const CORS_ORIGIN = process.env.CORS_ORIGIN ?? 'http://127.0.0.1:3000'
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

authRouter.get('/callback', async (req, res) => {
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

    const jwtToken = authService.createJWTToken(spotifyTokens)

    res.cookie(COOKIE_NAME, jwtToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
      path: '/',
      maxAge: spotifyTokens.expires_in * 1000
    })

    res.redirect(CORS_ORIGIN)
  } catch (error) {
    logError('auth.callback', 'authentication_failed', error)
    res.status(500).json({ error: 'authentication_failed' })
  }
})

authRouter.post('/refresh', async (req, res) => {
  try {
    const cookie = req.cookies?.[COOKIE_NAME]
    if (!cookie) {
      return res.status(401).json({ error: 'no_session' })
    }

    const decoded = authService.verifyJWTToken(cookie)
    
    const newTokens = await authService.refreshAccessToken(decoded.refresh_token)

    const newJwtToken = authService.createJWTToken({
      ...newTokens,
      refresh_token: decoded.refresh_token
    })

    res.cookie(COOKIE_NAME, newJwtToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
      path: '/',
      maxAge: newTokens.expires_in * 1000
    })

    res.json({ ok: true })
  } catch (error) {
    logError('auth.refresh', 'refresh_failed', error)
    res.status(401).json({ error: 'refresh_failed' })
  }
})

authRouter.post('/logout', (_req, res) => {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/'
  })
  res.json({ ok: true, message: 'Logged out successfully' })
})
