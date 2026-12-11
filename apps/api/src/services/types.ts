export interface SpotifyImage {
  url: string
  height: number | null
  width: number | null
}

export interface SpotifyProfile {
  id: string
  display_name: string | null
  images?: SpotifyImage[]
}

export interface SpotifyArtist {
  id: string
  name: string
  images?: SpotifyImage[]
  followers?: { total: number }
}

export interface SpotifyAlbum {
  id: string
  name: string
  release_date: string
  images?: SpotifyImage[]
  external_urls?: { spotify: string }
}

export interface SpotifyPlaylist {
  id: string
  name: string
  images?: SpotifyImage[]
  owner?: { display_name: string }
  external_urls?: { spotify: string }
}

export interface SpotifyPage<T> {
  items: T[]
  next: string | null
  total: number
  limit: number
  offset: number
}

export interface SpotifyRecentPlay {
  played_at: string
  track: {
    id: string | null
    type: 'track'
    name: string
    artists: { name: string }[]
    album: { images?: SpotifyImage[] }
    external_urls?: { spotify: string }
  } | null
}

export interface SpotifyRecentHistory {
  items: SpotifyRecentPlay[]
}
