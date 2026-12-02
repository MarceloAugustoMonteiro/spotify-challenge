'use client'
import AuthFeedback from '../../components/AuthFeedback'
import React, { useState } from 'react'
import { useRequireAuth } from '../../hooks/useRequireAuth'
import Modal from '../../components/Modal'
import { useModal } from '../../hooks/useModal'
import { useQueryClient } from '@tanstack/react-query'
import { usePlaylists } from '../../hooks/useSpotify'
import QueryFeedback from '../../components/QueryFeedback'
import styles from './page.module.css'

const API = process.env.NEXT_PUBLIC_API_BASE_URL!

export default function PlaylistsPage() {
  const {
    isAuthenticated,
    identity,
    loading: authLoading,
    error: authError,
    status,
    retry,
    retryAfter
  } = useRequireAuth()
  const client = useQueryClient()
  const query = usePlaylists(identity, isAuthenticated)
  const { items: playlists, hasNextPage: hasMore, isFetching: loading, loadMore: load } = query
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [newPlaylistName, setNewPlaylistName] = useState('')
  const { modalState, showSuccess, showError, closeModal } = useModal()
  const createPlaylist = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!newPlaylistName.trim()) {
      return
    }

    try {
      const res = await fetch(`${API}/api/playlists`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name: newPlaylistName,
          isPublic: true
        })
      })

      if (res.ok) {
        // Refetch from offset zero: prepending to cached pages would shift the
        // server offsets and could skip playlists at the next page boundary.
        await client.resetQueries({ queryKey: ['playlists', identity], exact: true })
        setNewPlaylistName('')
        setShowCreateModal(false)
        showSuccess('Sucesso!', 'Playlist criada.')
      } else {
        showError('Erro', 'Não foi possível criar a playlist. Tente novamente.')
      }
    } catch (error) {
      showError('Erro', 'Ocorreu um erro ao criar a playlist. Verifique sua conexão.')
    }
  }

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
        <div className={styles.headerContent}>
          <h1 className={styles.title}>Minhas Playlists</h1>
          <p className={styles.subtitle}>Sua coleção pessoal de playlists</p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className={styles.createButton}
        >
          Criar playlist
        </button>
      </header>

      {query.error && (
        <QueryFeedback
          error={query.error}
          retry={query.retry}
          fetching={loading}
        />
      )}
      {query.isPending && !query.error && <p role="status">Carregando playlists...</p>}
      <div className={styles.playlistsList}>
        {playlists.map((playlist) => (
          <div
            key={playlist.id}
            className={styles.playlistCard}
            onClick={() => {
              if (playlist.external_urls?.spotify) {
                window.open(playlist.external_urls.spotify, '_blank')
              }
            }}
          >
            {playlist.images?.[0] ? (
              <img
                src={playlist.images[0].url}
                alt={playlist.name}
                width={64}
                height={64}
                className={styles.playlistImage}
              />
            ) : (
              <div className={styles.playlistPlaceholder}>🎵</div>
            )}
            <div className={styles.playlistInfo}>
              <h3 className={styles.playlistName}>{playlist.name}</h3>
              <p className={styles.playlistOwner}>{playlist.owner?.display_name}</p>
            </div>
          </div>
        ))}
      </div>

      {playlists.length === 0 && !loading && !query.error && !query.isPending && (
        <p className={styles.emptyState}>
          Nenhuma playlist encontrada. Crie sua primeira playlist!
        </p>
      )}

      {hasMore && playlists.length > 0 && (
        <div className={styles.loadMoreWrapper}>
          <button
            onClick={load}
            disabled={loading}
            className={styles.loadMoreButton}
          >
            {loading ? 'Carregando...' : 'Carregar mais'}
          </button>
        </div>
      )}

      {showCreateModal && (
        <div
          className={styles.modalOverlay}
          onClick={() => setShowCreateModal(false)}
        >
          <div
            className={styles.modalContent}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setShowCreateModal(false)}
              className={styles.modalClose}
            >
              ×
            </button>

            <h2 className={styles.modalTitle}>Dê um nome a sua playlist</h2>

            <form
              onSubmit={createPlaylist}
              className={styles.modalForm}
            >
              <input
                type="text"
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                placeholder="Minha playlist #1"
                required
                autoFocus
                className={styles.modalInput}
              />

              <button
                type="submit"
                className={styles.modalSubmitButton}
              >
                Criar
              </button>
            </form>
          </div>
        </div>
      )}

      <Modal
        isOpen={modalState.isOpen}
        onClose={closeModal}
        title={modalState.title}
        message={modalState.message}
        type={modalState.type}
      />
    </div>
  )
}
