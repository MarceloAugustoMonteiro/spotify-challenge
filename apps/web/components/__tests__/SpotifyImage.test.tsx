import React from 'react'
import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { ImageConfigContext } from 'next/dist/shared/lib/image-config-context.shared-runtime'
import { imageConfigDefault } from 'next/dist/shared/lib/image-config'
import nextConfig from '../../next.config'
import { selectSpotifyImage, type SpotifyImageSource } from '../../utils/spotifyImages'
import SpotifyImage from '../SpotifyImage'

const cover = (width: number) => ({
  url: `https://i.scdn.co/image/cover-${width}`,
  width,
  height: width
})

describe('Spotify image selection', () => {
  it('selects the smallest source suitable for a 3x display without mutating the API array', () => {
    const images = [cover(640), cover(300), cover(64)]

    expect(selectSpotifyImage(images, 56)).toEqual(cover(300))
    expect(images.map((image) => image.width)).toEqual([640, 300, 64])
    expect(selectSpotifyImage(images, 128)).toEqual(cover(640))
  })

  it('uses the largest available source when every source is smaller than requested', () => {
    expect(selectSpotifyImage([cover(64), cover(160)], 128)).toEqual(cover(160))
  })

  it('supports profile images whose dimensions are null or omitted', () => {
    const image = { url: 'https://i.scdn.co/image/profile', width: null, height: null }

    expect(selectSpotifyImage([image], 128)).toEqual(image)
    expect(selectSpotifyImage([{ url: image.url }], 128)?.url).toBe(image.url)
  })

  it('ignores missing, malformed and unsupported sources', () => {
    expect(selectSpotifyImage(undefined, 64)).toBeUndefined()
    expect(selectSpotifyImage(null, 64)).toBeUndefined()
    expect(
      selectSpotifyImage(
        [
          { url: 'invalid' },
          { url: 'http://i.scdn.co/image/cover' },
          { url: 'https://i.scdn.co.example.com/image/cover' },
          { url: 'https://i.scdn.co:444/image/cover' }
        ],
        64
      )
    ).toBeUndefined()
  })

  it('supports playlist mosaics and both Spotify image CDN hosts', () => {
    for (const host of [
      'mosaic.scdn.co',
      'image-cdn-ak.spotifycdn.com',
      'image-cdn-fa.spotifycdn.com'
    ]) {
      const image = { url: `https://${host}/cover` }

      expect(selectSpotifyImage([image], 64)).toEqual(image)
    }
  })
})

describe('SpotifyImage', () => {
  const sizes = '(max-width: 1024px) 48px, 56px'
  const image = (images: SpotifyImageSource[] | null = [cover(300)]) => (
    <ImageConfigContext.Provider value={{ ...imageConfigDefault, ...nextConfig.images }}>
      <SpotifyImage
        images={images}
        alt=""
        width={56}
        height={56}
        sizes={sizes}
        className="cover"
        fallback={<span>Sem capa</span>}
      />
    </ImageConfigContext.Provider>
  )

  it('renders a lazy, decorative Next image with responsive sizes and reserved dimensions', () => {
    render(image())
    const img = screen.getByRole('presentation')

    expect(img).toHaveAttribute('data-nimg', '1')
    expect(img).toHaveAttribute('sizes', sizes)
    expect(img).toHaveAttribute('width', '56')
    expect(img).toHaveAttribute('height', '56')
    expect(img).toHaveAttribute('loading', 'lazy')
    expect(img.getAttribute('srcset')).toContain('/_next/image?url=')
    expect(img.getAttribute('srcset')).toContain('w=144')
    expect(img.getAttribute('src')).toContain(encodeURIComponent(cover(300).url))
  })

  it('preserves the fallback for null, empty and failed images and recovers for a new source', () => {
    const view = render(image(null))

    expect(screen.getByText('Sem capa')).toBeInTheDocument()
    view.rerender(image([]))
    expect(screen.getByText('Sem capa')).toBeInTheDocument()
    view.rerender(image())
    fireEvent.error(screen.getByRole('presentation'))
    expect(screen.queryByRole('presentation')).not.toBeInTheDocument()
    expect(screen.getByText('Sem capa')).toBeInTheDocument()
    view.rerender(image([cover(640)]))
    expect(screen.getByRole('presentation')).toBeInTheDocument()
    expect(screen.queryByText('Sem capa')).not.toBeInTheDocument()
  })
})
