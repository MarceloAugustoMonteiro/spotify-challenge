import { spotifyClient } from '../http/spotifyClient'
import axios from 'axios'
import { HttpError } from '../http/errors'
import type {
  SpotifyProfile,
  SpotifyArtist,
  SpotifyAlbum,
  SpotifyPlaylist,
  SpotifyPage,
  SpotifyRecentHistory
} from './types'

const SPOTIFY_API_BASE_URL = 'https://api.spotify.com/v1'

export class SpotifyService {
  async getRecentlyPlayed(accessToken: string) {
    try {
      const { data } = await spotifyClient.get<SpotifyRecentHistory>(
        `${SPOTIFY_API_BASE_URL}/me/player/recently-played?limit=50`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      )

      return data
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 403) {
        const body = error.response.data
        const message = typeof body === 'string' ? body : body?.error?.message

        if (typeof message === 'string' && /insufficient client scope/i.test(message)) {
          throw new HttpError(403, 'spotify_history_permission_required')
        }
      }

      throw error
    }
  }

  async getUserProfile(accessToken: string) {
    const { data } = await spotifyClient.get<SpotifyProfile>(`${SPOTIFY_API_BASE_URL}/me`, {
      headers: { Authorization: `Bearer ${accessToken}` }
    })

    return data
  }

  async getTopArtists(
    accessToken: string,
    params: {
      limit?: number
      offset?: number
      timeRange?: string
    } = {}
  ) {
    const { limit = 20, offset = 0, timeRange = 'short_term' } = params

    const { data } = await spotifyClient.get<SpotifyPage<SpotifyArtist>>(
      `${SPOTIFY_API_BASE_URL}/me/top/artists?limit=${limit}&offset=${offset}&time_range=${timeRange}`,
      {
        headers: { Authorization: `Bearer ${accessToken}` }
      }
    )

    return data
  }

  async getArtist(accessToken: string, artistId: string) {
    const { data } = await spotifyClient.get<SpotifyArtist>(
      `${SPOTIFY_API_BASE_URL}/artists/${artistId}`,
      {
        headers: { Authorization: `Bearer ${accessToken}` }
      }
    )

    return data
  }

  async getArtistAlbums(
    accessToken: string,
    artistId: string,
    params: {
      limit?: number
      offset?: number
      includeGroups?: string
    } = {}
  ) {
    const { limit = 20, offset = 0, includeGroups = 'album,single' } = params

    const { data } = await spotifyClient.get<SpotifyPage<SpotifyAlbum>>(
      `${SPOTIFY_API_BASE_URL}/artists/${artistId}/albums?limit=${limit}&offset=${offset}&include_groups=${includeGroups}`,
      {
        headers: { Authorization: `Bearer ${accessToken}` }
      }
    )

    return data
  }

  async getUserPlaylists(
    accessToken: string,
    params: {
      limit?: number
      offset?: number
    } = {}
  ) {
    const { limit = 20, offset = 0 } = params

    const { data } = await spotifyClient.get<SpotifyPage<SpotifyPlaylist>>(
      `${SPOTIFY_API_BASE_URL}/me/playlists?limit=${limit}&offset=${offset}`,
      {
        headers: { Authorization: `Bearer ${accessToken}` }
      }
    )

    return data
  }

  async removePlaylistFromLibrary(accessToken: string, playlistId: string) {
    await spotifyClient.delete(`${SPOTIFY_API_BASE_URL}/me/library`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      params: { uris: `spotify:playlist:${playlistId}` }
    })
  }

  async createPlaylist(
    accessToken: string,
    playlistData: {
      name: string
      description?: string
      public?: boolean
    }
  ) {
    const { data } = await spotifyClient.post<SpotifyPlaylist>(
      `${SPOTIFY_API_BASE_URL}/me/playlists`,
      {
        name: playlistData.name,
        description: playlistData.description,
        public: Boolean(playlistData.public)
      },
      {
        headers: { Authorization: `Bearer ${accessToken}` }
      }
    )

    return data
  }
}

export const spotifyService = new SpotifyService()
