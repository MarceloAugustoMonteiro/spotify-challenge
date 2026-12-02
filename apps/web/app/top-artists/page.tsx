'use client'
import AuthFeedback from '../../components/AuthFeedback'
import React from 'react'
import { useRouter } from 'next/navigation'
import { useRequireAuth } from '../../hooks/useRequireAuth'
import { useTopArtists } from '../../hooks/useSpotify'
import QueryFeedback from '../../components/QueryFeedback'
import styles from './page.module.css'

export default function TopArtists() {
  const router = useRouter()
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
    return (
      <div className={styles.container}>
        <p className={styles.emptyState}>Carregando...</p>
      </div>
    )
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
      {query.isPending && !query.error && <p role="status">Carregando artistas...</p>}
      <div className={styles.artistsList}>
        {items.map((artist) => (
          <div
            key={artist.id}
            onClick={() => router.push(`/artists/${artist.id}`)}
            className={styles.artistCard}
          >
            <img
              src={artist.images?.[0]?.url || 'https://via.placeholder.com/64'}
              alt={artist.name}
              width={64}
              height={64}
              className={styles.artistImage}
            />
            <h3 className={styles.artistName}>{artist.name}</h3>
          </div>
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
            {loading ? 'Carregando...' : 'Carregar mais artistas'}
          </button>
        </div>
      )}
    </div>
  )
}
