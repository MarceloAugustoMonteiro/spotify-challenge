import { afterEach, describe, expect, it, vi } from 'vitest'
import nextConfig from '../next.config'

afterEach(() => vi.unstubAllEnvs())

describe('canonical local frontend origin', () => {
  it('redirects localhost routes to the frontend origin used by CORS and OAuth', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'http://127.0.0.1:3001')
    vi.stubEnv('CORS_ORIGIN', 'http://127.0.0.1:3000')

    expect(await nextConfig.redirects!()).toEqual([
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'localhost(?::[0-9]+)?' }],
        destination: 'http://127.0.0.1:3000/:path*',
        permanent: false
      }
    ])
  })

  it('uses the configured frontend port', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'http://127.0.0.1:4001')
    vi.stubEnv('CORS_ORIGIN', 'http://127.0.0.1:4000')

    expect((await nextConfig.redirects!())[0].destination).toBe('http://127.0.0.1:4000/:path*')
  })

  it.each(['https://api.example.com', 'https://127.0.0.1:3001', '', 'invalid-url'])(
    'does not redirect a nonlocal, missing or invalid API configuration (%s)',
    async (apiUrl) => {
      vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', apiUrl)
      vi.stubEnv('CORS_ORIGIN', 'https://web.example.com')

      expect(await nextConfig.redirects!()).toEqual([])
    }
  )
})
