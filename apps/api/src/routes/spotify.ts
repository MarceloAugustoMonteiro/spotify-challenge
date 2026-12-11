import { Router, type ErrorRequestHandler } from 'express'
import { z } from 'zod'
import { spotifyService } from '../services/SpotifyService'
import { requireAuth } from '../middleware/requireAuth'
import { sessionService } from '../session/SessionService'
import { clearSessionCookie } from '../session/cookie'
import { env } from '../config/env'
import { errorHandler, classifyError } from '../http/errors'

const integerQuery = (max: number, fallback: number) =>
  z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(z.number().int().min(0).max(max))
    .default(fallback)

const pagination = z.object({
  limit: integerQuery(50, 20).refine((value) => value >= 1),
  offset: integerQuery(Number.MAX_SAFE_INTEGER, 0)
})

const topQuery = pagination.extend({
  time_range: z.enum(['short_term', 'medium_term', 'long_term']).default('short_term')
})

const albumQuery = pagination.extend({
  include_groups: z
    .string()
    .refine((value) =>
      value
        .split(',')
        .every((group) => ['album', 'single', 'appears_on', 'compilation'].includes(group))
    )
    .default('album,single')
})

const spotifyIdParams = z.object({
  id: z
    .string()
    .regex(/^[a-zA-Z0-9]+$/)
    .max(64)
})

const playlistBody = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().max(300).optional(),
  isPublic: z.boolean().default(false)
})

export const spotifyRouter = Router()
spotifyRouter.use(requireAuth)

spotifyRouter.get('/me', async (_req, res) => {
  res.json(await spotifyService.getUserProfile(res.locals.accessToken))
})

spotifyRouter.get('/recently-played', async (_req, res) => {
  res.json(await spotifyService.getRecentlyPlayed(res.locals.accessToken))
})

spotifyRouter.get('/top-artists', async (req, res) => {
  const { limit, offset, time_range } = topQuery.parse(req.query)

  res.json(
    await spotifyService.getTopArtists(res.locals.accessToken, {
      limit,
      offset,
      timeRange: time_range
    })
  )
})

spotifyRouter.get('/artists/:id', async (req, res) => {
  const { id } = spotifyIdParams.parse(req.params)

  res.json(await spotifyService.getArtist(res.locals.accessToken, id))
})

spotifyRouter.get('/artists/:id/albums', async (req, res) => {
  const { id } = spotifyIdParams.parse(req.params)
  const { limit, offset, include_groups } = albumQuery.parse(req.query)

  res.json(
    await spotifyService.getArtistAlbums(res.locals.accessToken, id, {
      limit,
      offset,
      includeGroups: include_groups
    })
  )
})

spotifyRouter.get('/playlists', async (req, res) => {
  const query = pagination.parse(req.query)

  res.json(await spotifyService.getUserPlaylists(res.locals.accessToken, query))
})

spotifyRouter.post('/playlists', async (req, res) => {
  const { name, description, isPublic } = playlistBody.parse(req.body)

  res.status(201).json(
    await spotifyService.createPlaylist(res.locals.accessToken, {
      name,
      description,
      public: isPublic
    })
  )
})

spotifyRouter.delete('/playlists/:id', async (req, res) => {
  const { id } = spotifyIdParams.parse(req.params)

  await spotifyService.removePlaylistFromLibrary(res.locals.accessToken, id)
  res.status(204).end()
})

const invalidateSession: ErrorRequestHandler = (error, req, res, next) => {
  if (classifyError(error).status === 401) {
    sessionService.revoke(req.cookies?.[env.COOKIE_NAME])
    clearSessionCookie(res)
  }

  next(error)
}

spotifyRouter.use(invalidateSession)
spotifyRouter.use(errorHandler)
