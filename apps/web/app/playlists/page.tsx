'use client'
import AuthFeedback from '../../components/AuthFeedback'
import React, { useRef, useState } from 'react'
import { useRequireAuth } from '../../hooks/useRequireAuth'
import Modal from '../../components/Modal'
import { useModal } from '../../hooks/useModal'
import { useMutation, useQueryClient } from '@tanstack/react-query'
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
  const submitting = useRef(false)

  const creation = useMutation({
    retry: false,
    networkMode: 'always',

    mutationFn: async (name: string) => {
      const res = await fetch(`${API}/api/playlists`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name,
          isPublic: true
        })
      })

      if (!res.ok) {
        throw new Error('playlist_creation_failed')
      }
    },

    onSuccess: async () => {
      await client.resetQueries({ queryKey: ['playlists', identity], exact: true })
      setNewPlaylistName('')
      setShowCreateModal(false)
      showSuccess('Sucesso!', 'Playlist criada.')
    }
  })

  const createPlaylist = async (e: React.FormEvent) => {
    e.preventDefault()

    if (submitting.current || !newPlaylistName.trim()) {
      return
    }

    submitting.current = true

    try {
      await creation.mutateAsync(newPlaylistName.trim())
    } catch {
      showError(
        'Erro ao criar playlist',
        'Não foi possível confirmar a criação da playlist. Antes de tentar novamente, verifique no Spotify se ela já foi criada.'
      )
    } finally {
      submitting.current = false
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
          disabled={creation.isPending}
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
          onClick={() => {
            if (!submitting.current) {
              setShowCreateModal(false)
            }
          }}
        >
          <div
            className={styles.modalContent}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setShowCreateModal(false)}
              disabled={creation.isPending}
              className={styles.modalClose}
            >
              ×
            </button>

            <h2 className={styles.modalTitle}>Dê um nome a sua playlist</h2>

            <form
              onSubmit={createPlaylist}
              aria-busy={creation.isPending}
              className={styles.modalForm}
            >
              <input
                type="text"
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                placeholder="Minha playlist #1"
                required
                disabled={creation.isPending}
                autoFocus
                className={styles.modalInput}
              />

              <button
                type="submit"
                disabled={creation.isPending}
                className={styles.modalSubmitButton}
              >
                {creation.isPending ? 'Criando...' : 'Criar'}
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
