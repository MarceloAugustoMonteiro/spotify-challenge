import imageHosts from '../config/spotify-image-hosts.json'

export interface SpotifyImageSource {
  url: string
  width?: number | null
  height?: number | null
}

function isSupportedImage(source: SpotifyImageSource) {
  try {
    const url = new URL(source.url)

    return (
      url.protocol === 'https:' &&
      imageHosts.includes(url.hostname) &&
      !url.port &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
    )
  } catch {
    return false
  }
}

export function selectSpotifyImage(
  images: readonly SpotifyImageSource[] | null | undefined,
  width: number
) {
  const supported = (images ?? []).filter(isSupportedImage)
  const sized = supported
    .filter(
      (image): image is SpotifyImageSource & { width: number } =>
        image.width != null && Number.isFinite(image.width) && image.width > 0
    )
    .sort((a, b) => a.width - b.width)

  // Keep covers sharp on high-density screens without always fetching the largest original.
  return (
    sized.find((image) => image.width >= width * 3) ??
    supported.find((image) => image.width == null) ??
    sized.at(-1)
  )
}
