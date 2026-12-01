import express from 'express'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import { env } from './config/env'
import { errorHandler } from './http/errors'
import { authRouter } from './routes/auth'
import { spotifyRouter } from './routes/spotify'

export function createApp() {
  const app = express()

  app.use(cors({ origin: env.CORS_ORIGIN, credentials: true, exposedHeaders: ['Retry-After'] }))
  app.use(express.json())
  app.use(cookieParser())
  app.get('/health', (_, res) => res.json({ ok: true }))
  app.use('/auth', authRouter)
  app.use('/api', spotifyRouter)
  app.use(errorHandler)

  return app
}
