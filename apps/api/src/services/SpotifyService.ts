import { spotifyClient } from '../http/spotifyClient'
import type {
  SpotifyProfile,
  SpotifyArtist,
  SpotifyAlbum,
  SpotifyPlaylist,
  SpotifyPage
} from './types'

const SPOTIFY_API_BASE_URL = 'https://api.spotify.com/v1'

export class SpotifyService {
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
    userId: string,
    playlistData: {
      name: string
      description?: string
      public?: boolean
    }
  ) {
    const { data } = await spotifyClient.post<SpotifyPlaylist>(
      `${SPOTIFY_API_BASE_URL}/users/${userId}/playlists`,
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
