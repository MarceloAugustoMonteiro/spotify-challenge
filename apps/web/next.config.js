const spotifyImageHosts = require('./config/spotify-image-hosts.json')

/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: spotifyImageHosts.map((hostname) => ({
      protocol: 'https',
      hostname,
      port: '',
      pathname: '/**',
      search: ''
    })),
    imageSizes: [32, 48, 56, 64, 80, 96, 112, 120, 128, 144, 160, 168, 192, 240, 256, 360, 384]
  },
  async redirects() {
    const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL

    if (!apiBaseUrl) {
      return []
    }

    let apiUrl
    let frontendUrl

    try {
      apiUrl = new URL(apiBaseUrl)
      frontendUrl = new URL(process.env.CORS_ORIGIN ?? 'http://127.0.0.1:3000')
    } catch {
      return []
    }

    // Local OAuth cookies belong to 127.0.0.1. Redirect before the browser mounts
    // the app so API calls and the Spotify callback use the same host.
    if (
      apiUrl.protocol !== 'http:' ||
      apiUrl.hostname !== '127.0.0.1' ||
      frontendUrl.protocol !== 'http:' ||
      frontendUrl.hostname !== '127.0.0.1'
    ) {
      return []
    }

    return [
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'localhost(?::[0-9]+)?' }],
        destination: `${frontendUrl.origin}/:path*`,
        permanent: false
      }
    ]
  }
}

module.exports = nextConfig
