import axios from 'axios'
import { ZodError } from 'zod'
import type { ErrorRequestHandler } from 'express'
import { logError } from '../utils/logError'

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string
  ) {
    super(code)
  }
}

export function classifyError(error: unknown): HttpError {
  if (error instanceof HttpError) {
    return error
  }

  if (error instanceof ZodError) {
    return new HttpError(400, 'invalid_input')
  }

  if (!axios.isAxiosError(error)) {
    return new HttpError(500, 'internal_error')
  }

  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
    return new HttpError(504, 'spotify_timeout')
  }

  const status = error.response?.status
  const data = error.response?.data

  if (status === 400 && data?.error === 'invalid_grant') {
    return new HttpError(401, 'unauthorized')
  }

  if (status === 401) {
    return new HttpError(401, 'unauthorized')
  }

  if (status === 403) {
    const message = typeof data === 'string' ? data : data?.error?.message

    return new HttpError(
      403,
      typeof message === 'string' &&
      message.includes('Active premium subscription required for the owner of the app')
        ? 'spotify_owner_premium_required'
        : 'spotify_forbidden'
    )
  }

  if (status === 404) {
    return new HttpError(404, 'spotify_not_found')
  }

  if (status === 429) {
    return new HttpError(429, 'spotify_rate_limited')
  }

  if (status === 400) {
    return new HttpError(400, 'spotify_bad_request')
  }

  return new HttpError(502, 'spotify_unavailable')
}

export const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  if (res.headersSent) {
    return _next(error)
  }

  const failure =
    error?.type === 'entity.parse.failed'
      ? new HttpError(400, 'invalid_input')
      : classifyError(error)

  if (failure.status === 429 && axios.isAxiosError(error)) {
    const retryAfter = error.response?.headers?.['retry-after']

    if (
      typeof retryAfter === 'string' &&
      (/^\d+$/.test(retryAfter) || Number.isFinite(Date.parse(retryAfter)))
    ) {
      res.setHeader('Retry-After', retryAfter)
    }
  }

  if (failure.status !== 401) {
    logError(`${req.method} ${req.route?.path ?? 'request'}`, failure.code, error)
  }

  res.status(failure.status).json({ error: failure.code })
}
