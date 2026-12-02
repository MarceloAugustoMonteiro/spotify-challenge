import type { Response } from 'express'
import { env } from '../config/env'

export const SESSION_TTL_MS = 24 * 60 * 60 * 1000

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? ('none' as const) : ('lax' as const),
    path: '/'
  }
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(env.COOKIE_NAME, sessionCookieOptions())
}
