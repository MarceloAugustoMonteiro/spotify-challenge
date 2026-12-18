'use client'
import Image from 'next/image'
import { useState, type ReactNode } from 'react'
import { selectSpotifyImage, type SpotifyImageSource } from '../utils/spotifyImages'

interface SpotifyImageProps {
  images?: readonly SpotifyImageSource[] | null
  alt: string
  width: number
  height: number
  sizes: string
  className: string
  fallback: ReactNode
}

export default function SpotifyImage({
  images,
  alt,
  width,
  height,
  sizes,
  className,
  fallback
}: SpotifyImageProps) {
  const source = selectSpotifyImage(images, width)
  const [failedSource, setFailedSource] = useState<string>()

  if (!source || failedSource === source.url) {
    return fallback
  }

  return (
    <Image
      src={source.url}
      alt={alt}
      width={width}
      height={height}
      sizes={sizes}
      className={className}
      onError={() => setFailedSource(source.url)}
    />
  )
}
