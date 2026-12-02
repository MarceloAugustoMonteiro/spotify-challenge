import type { RequestHandler } from 'express'
import { env } from '../config/env'
import { sessionService } from '../session/SessionService'
import { clearSessionCookie } from '../session/cookie'
import { classifyError } from '../http/errors'

export const requireAuth: RequestHandler = async (req, res, next) => {
  try {
    res.locals.accessToken = await sessionService.accessToken(req.cookies?.[env.COOKIE_NAME])
    res.setHeader('Cache-Control', 'no-store')
    next()
  } catch (error) {
    if (classifyError(error).status === 401) {
      clearSessionCookie(res)
    }

    next(error)
  }
}
