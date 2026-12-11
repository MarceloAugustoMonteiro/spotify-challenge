import { spotifyClient } from '../http/spotifyClient'
import { env } from '../config/env'

const SPOTIFY_AUTH_URL = 'https://accounts.spotify.com/api/token'
const CLIENT_ID = env.SPOTIFY_CLIENT_ID
const CLIENT_SECRET = env.SPOTIFY_CLIENT_SECRET
const REDIRECT_URI = env.SPOTIFY_REDIRECT_URI

interface SpotifyTokenResponse {
  access_token: string
  refresh_token: string
  expires_in: number
}

export class AuthService {
  async exchangeCodeForToken(code: string): Promise<SpotifyTokenResponse> {
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: REDIRECT_URI
    })

    const basic = Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString('base64')

    const { data } = await spotifyClient.post<SpotifyTokenResponse>(
      SPOTIFY_AUTH_URL,
      body.toString(),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Basic ${basic}`
        }
      }
    )

    return data
  }

  async refreshAccessToken(
    refreshToken: string
  ): Promise<Omit<SpotifyTokenResponse, 'refresh_token'> & { refresh_token?: string }> {
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken
    })

    const basic = Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString('base64')

    const { data } = await spotifyClient.post<
      Omit<SpotifyTokenResponse, 'refresh_token'> & { refresh_token?: string }
    >(SPOTIFY_AUTH_URL, body.toString(), {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${basic}`
      }
    })

    return data
  }

  generateAuthorizationUrl(state: string): string {
    const scopes = [
      'user-read-email',
      'user-read-private',
      'playlist-read-private',
      'playlist-modify-private',
      'playlist-modify-public',
      'user-top-read',
      'user-read-recently-played'
    ]

    const params = new URLSearchParams({
      response_type: 'code',
      state,
      client_id: CLIENT_ID,
      scope: scopes.join(' '),
      redirect_uri: REDIRECT_URI
    })

    return `https://accounts.spotify.com/authorize?${params.toString()}`
  }
}

export const authService = new AuthService()
