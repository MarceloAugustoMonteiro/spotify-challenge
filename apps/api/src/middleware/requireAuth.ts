import type { RequestHandler } from 'express'
import { authService } from '../services/AuthService'
import { env } from '../config/env'
import { HttpError } from '../http/errors'

export const requireAuth: RequestHandler = (req, res, next) => {
  try {
    const cookie = req.cookies?.[env.COOKIE_NAME]

    if (typeof cookie !== 'string') {
      throw new Error('missing_session')
    }

    const accessToken = authService.extractAccessToken(cookie)

    if (!accessToken) {
      throw new Error('invalid_session')
    }

    res.locals.accessToken = accessToken
    next()
  } catch {
    next(new HttpError(401, 'unauthorized'))
  }
}
