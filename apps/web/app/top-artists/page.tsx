'use client'
import SpotifyImage from '../../components/SpotifyImage'
import TopArtistsSkeleton from './TopArtistsSkeleton'
import LoadingSpinner from '../../components/LoadingSpinner'
import AuthFeedback from '../../components/AuthFeedback'
import React from 'react'
import Link from 'next/link'
import { useRequireAuth } from '../../hooks/useRequireAuth'
import { useTopArtists } from '../../hooks/useSpotify'
import QueryFeedback from '../../components/QueryFeedback'
import styles from './page.module.css'

export default function TopArtists() {
  const {
    isAuthenticated,
    identity,
    loading: authLoading,
    error: authError,
    status,
    retry,
    retryAfter
  } = useRequireAuth()
  const query = useTopArtists(identity, isAuthenticated)
  const { items, hasNextPage: hasMore, isFetching: loading, loadMore: load } = query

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
    return <TopArtistsSkeleton page />
  }

  if (!isAuthenticated) {
    return null
  }

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <h1 className={styles.title}>Top Artistas</h1>
        <p className={styles.subtitle}>Aqui você encontra seus artistas preferidos</p>
      </header>

      {query.error && (
        <QueryFeedback
          error={query.error}
          retry={query.retry}
          fetching={loading}
        />
      )}
      {query.isPending && !query.error && <TopArtistsSkeleton />}
      <div className={styles.artistsList}>
        {items.map((artist) => (
          <Link
            key={artist.id}
            href={`/artists/${artist.id}`}
            className={styles.artistCard}
          >
            <SpotifyImage
              images={artist.images}
              alt=""
              width={64}
              height={64}
              sizes="(max-width: 1024px) 48px, 64px"
              className={styles.artistImage}
              fallback={
                <div
                  className={styles.artistImage}
                  aria-hidden="true"
                />
              }
            />
            <h3 className={styles.artistName}>{artist.name}</h3>
          </Link>
        ))}
      </div>

      {items.length === 0 && !loading && !query.error && !query.isPending && (
        <p className={styles.emptyState}>
          Nenhum artista encontrado. Ouça mais músicas no Spotify para ver seus artistas favoritos
          aqui!
        </p>
      )}

      {hasMore && items.length > 0 && (
        <div className={styles.loadMoreWrapper}>
          <button
            onClick={load}
            disabled={loading}
            className={styles.loadMoreButton}
          >
            {loading ? (
              <LoadingSpinner
                inline
                label="Carregando artistas..."
              />
            ) : (
              'Carregar mais artistas'
            )}
          </button>
        </div>
      )}
    </div>
  )
}
