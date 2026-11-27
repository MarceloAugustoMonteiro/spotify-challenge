import { Router } from 'express'
import axios from 'axios'
import { authService } from '../services/AuthService'
import { spotifyService } from '../services/SpotifyService'
import { logError } from '../utils/logError'

const COOKIE_NAME = process.env.COOKIE_NAME ?? 'sp_session'

export const spotifyRouter = Router()

function getAccessTokenFromCookie(cookie?: string): string {
  if (!cookie) {
    throw new Error('no_session')
  }
  return authService.extractAccessToken(cookie)
}

spotifyRouter.get('/me', async (req, res) => {
  try {
    const accessToken = getAccessTokenFromCookie(req.cookies?.[COOKIE_NAME])
    const data = await spotifyService.getUserProfile(accessToken)
    res.json(data)
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 403) {
      const data = error.response.data
      const message = typeof data === 'string' ? data : data?.error?.message
      const premiumRequired = typeof message === 'string' &&
        message.includes('Active premium subscription required for the owner of the app')

      logError('spotify.profile', premiumRequired ? 'spotify_owner_premium_required' : 'spotify_forbidden', error)
      return res.status(403).json({
        error: premiumRequired ? 'spotify_owner_premium_required' : 'spotify_forbidden'
      })
    }

    logError('spotify.profile', 'unauthorized', error)
    res.status(401).json({ error: 'unauthorized' })
  }
})

spotifyRouter.get('/top-artists', async (req, res) => {
  try {
    const accessToken = getAccessTokenFromCookie(req.cookies?.[COOKIE_NAME])
    
    const params = {
      limit: Number(req.query.limit ?? 20),
      offset: Number(req.query.offset ?? 0),
      timeRange: (req.query.time_range as string) ?? 'short_term'
    }

    const data = await spotifyService.getTopArtists(accessToken, params)
    res.json(data)
  } catch (error) {
    logError('spotify.top_artists', 'unauthorized', error)
    res.status(401).json({ error: 'unauthorized' })
  }
})

spotifyRouter.get('/artists/:id', async (req, res) => {
  try {
    const accessToken = getAccessTokenFromCookie(req.cookies?.[COOKIE_NAME])
    const { id } = req.params
    
    const data = await spotifyService.getArtist(accessToken, id)
    res.json(data)
  } catch (error) {
    logError('spotify.artist', 'unauthorized', error)
    res.status(401).json({ error: 'unauthorized' })
  }
})

spotifyRouter.get('/artists/:id/albums', async (req, res) => {
  try {
    const accessToken = getAccessTokenFromCookie(req.cookies?.[COOKIE_NAME])
    const { id } = req.params
    
    const params = {
      limit: Number(req.query.limit ?? 20),
      offset: Number(req.query.offset ?? 0),
      includeGroups: (req.query.include_groups as string) ?? 'album,single'
    }

    const data = await spotifyService.getArtistAlbums(accessToken, id, params)
    res.json(data)
  } catch (error) {
    logError('spotify.albums', 'unauthorized', error)
    res.status(401).json({ error: 'unauthorized' })
  }
})

spotifyRouter.get('/playlists', async (req, res) => {
  try {
    const accessToken = getAccessTokenFromCookie(req.cookies?.[COOKIE_NAME])
    
    const params = {
      limit: Number(req.query.limit ?? 20),
      offset: Number(req.query.offset ?? 0)
    }

    const data = await spotifyService.getUserPlaylists(accessToken, params)
    res.json(data)
  } catch (error) {
    logError('spotify.playlists', 'unauthorized', error)
    res.status(401).json({ error: 'unauthorized' })
  }
})

spotifyRouter.post('/playlists', async (req, res) => {
  try {
    const accessToken = getAccessTokenFromCookie(req.cookies?.[COOKIE_NAME])
    
    const user = await spotifyService.getUserProfile(accessToken)
    
    const { name, description, isPublic } = req.body as {
      name: string
      description?: string
      isPublic?: boolean
    }

    const data = await spotifyService.createPlaylist(
      accessToken,
      user.id,
      {
        name,
        description,
        public: isPublic
      }
    )

    res.status(201).json(data)
  } catch (error) {
    logError('spotify.create_playlist', 'create_failed', error)
    res.status(400).json({ error: 'create_failed' })
  }
})
