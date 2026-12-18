'use client'
import SpotifyImage from '../../../components/SpotifyImage'
import { AlbumsSkeleton, ArtistHeaderSkeleton, ArtistPageSkeleton } from './ArtistSkeleton'
import LoadingSpinner from '../../../components/LoadingSpinner'
import AuthFeedback from '../../../components/AuthFeedback'
import React from 'react'
import { useRouter } from 'next/navigation'
import { use } from 'react'
import { useRequireAuth } from '../../../hooks/useRequireAuth'
import { useAlbums, useArtist } from '../../../hooks/useSpotify'
import QueryFeedback from '../../../components/QueryFeedback'
import { ArrowLeftIcon, MusicIcon } from '../../../components/icons'
import styles from './page.module.css'
import { formatDate } from '../../../utils/formatDate'

export default function ArtistAlbumsPage({ params }: { params: Promise<{ id: string }> }) {
  const router = useRouter()
  const resolvedParams = use(params)
  const {
    isAuthenticated,
    identity,
    loading: authLoading,
    error: authError,
    status,
    retry,
    retryAfter
  } = useRequireAuth()
  const artistQuery = useArtist(resolvedParams.id, identity, isAuthenticated)
  const artist = artistQuery.data
  const query = useAlbums(resolvedParams.id, identity, isAuthenticated)
  const { items: albums, hasNextPage: hasMore, isFetching: loading, loadMore: load } = query

  if (authError) {
    return (
      <AuthFeedback
        error={authError}
        status={status}
        retry={retry}
        retryAfter={retryAfter}
      />
    )
  }

  if (authLoading) {
    return <ArtistPageSkeleton />
  }

  if (!isAuthenticated) {
    return null
  }

  return (
    <div className={styles.container}>
      {artistQuery.error && (
        <QueryFeedback
          error={artistQuery.error}
          retry={() => {
            void artistQuery.refetch({ cancelRefetch: false })
          }}
          fetching={artistQuery.isFetching}
        />
      )}
      {query.error && (
        <QueryFeedback
          error={query.error}
          retry={query.retry}
          fetching={loading}
        />
      )}
      {artistQuery.isPending && !artistQuery.error && <ArtistHeaderSkeleton />}
      {artist && (
        <header className={styles.header}>
          <button
            onClick={() => router.back()}
            aria-label="Voltar"
            className={styles.backButton}
          >
            <ArrowLeftIcon />
          </button>

          <SpotifyImage
            images={artist.images}
            alt={artist.name}
            width={120}
            height={120}
            sizes="(max-width: 1024px) 80px, 120px"
            className={styles.artistImage}
            fallback={
              <div
                className={styles.artistImage}
                aria-hidden="true"
              />
            }
          />

          <div className={styles.artistInfo}>
            <h1 className={styles.artistName}>{artist.name}</h1>
            <p className={styles.artistFollowers}>
              {artist.followers && `${artist.followers.total.toLocaleString('pt-BR')} seguidores`}
            </p>
          </div>
        </header>
      )}

      {query.isPending && !query.error && <AlbumsSkeleton />}
      <div className={styles.albumsList}>
        {albums.map((album) => (
          <a
            key={album.id}
            href={
              album.external_urls?.spotify ||
              `https://open.spotify.com/album/${encodeURIComponent(album.id)}`
            }
            target="_blank"
            rel="noopener noreferrer"
            className={styles.albumCard}
          >
            <SpotifyImage
              images={album.images}
              alt=""
              width={64}
              height={64}
              sizes="(max-width: 1024px) 48px, 64px"
              className={styles.albumImage}
              fallback={
                <div className={styles.albumPlaceholder}>
                  <MusicIcon />
                </div>
              }
            />
            <div className={styles.albumInfo}>
              <h3 className={styles.albumName}>{album.name}</h3>
              <p className={styles.albumYear}>{formatDate(album.release_date)}</p>
            </div>
          </a>
        ))}
      </div>

      {albums.length === 0 && !loading && !query.error && !query.isPending && (
        <p className={styles.emptyState}>Nenhum álbum encontrado para este artista.</p>
      )}

      {hasMore && albums.length > 0 && (
        <div className={styles.loadMoreWrapper}>
          <button
            onClick={load}
            disabled={loading}
            className={styles.loadMoreButton}
          >
            {loading ? (
              <LoadingSpinner
                inline
                label="Carregando álbuns..."
              />
            ) : (
              'Carregar mais álbuns'
            )}
          </button>
        </div>
      )}
    </div>
  )
}
