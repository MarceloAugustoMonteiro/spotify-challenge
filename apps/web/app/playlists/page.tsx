'use client'
import SpotifyImage from '../../components/SpotifyImage'
import PlaylistsSkeleton from './PlaylistsSkeleton'
import RemovePlaylistDialog from './RemovePlaylistDialog'
import LoadingSpinner from '../../components/LoadingSpinner'
import AuthFeedback from '../../components/AuthFeedback'
import React, { useId, useRef, useState } from 'react'
import { useRequireAuth } from '../../hooks/useRequireAuth'
import Modal from '../../components/Modal'
import Dialog from '../../components/Dialog'
import { useModal } from '../../hooks/useModal'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { usePlaylists, type Playlist } from '../../hooks/useSpotify'
import QueryFeedback from '../../components/QueryFeedback'
import { MusicIcon, TrashIcon } from '../../components/icons'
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
  const [nameInvalid, setNameInvalid] = useState(false)
  const [selectedPlaylist, setSelectedPlaylist] = useState<Playlist | null>(null)
  const [removalNotice, setRemovalNotice] = useState('')
  const { modalState, showSuccess, showError, closeModal } = useModal()
  const submitting = useRef(false)
  const createButtonRef = useRef<HTMLButtonElement>(null)
  const removalButtonRef = useRef<HTMLButtonElement | null>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const titleId = useId()
  const descriptionId = useId()
  const nameId = useId()
  const nameErrorId = useId()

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

    if (submitting.current) {
      return
    }

    if (!newPlaylistName.trim()) {
      setNameInvalid(true)
      nameRef.current?.focus()

      return
    }

    setNameInvalid(false)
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
    return <PlaylistsSkeleton page />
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
          ref={createButtonRef}
          onClick={() => {
            setNameInvalid(false)
            setShowCreateModal(true)
          }}
          disabled={creation.isPending}
          className={styles.createButton}
        >
          Criar playlist
        </button>
      </header>

      <p
        aria-live="polite"
        role={removalNotice ? 'status' : undefined}
        className={styles.removalNotice}
      >
        {removalNotice}
      </p>

      {query.error && (
        <QueryFeedback
          error={query.error}
          retry={query.retry}
          fetching={loading}
        />
      )}
      {query.isPending && !query.error && <PlaylistsSkeleton />}
      {!query.isPending && (
        <div className={styles.playlistsList}>
          {playlists.map((playlist) => (
            <div
              key={playlist.id}
              className={styles.playlistCard}
            >
              <a
                className={styles.playlistLink}
                href={
                  playlist.external_urls?.spotify ||
                  `https://open.spotify.com/playlist/${encodeURIComponent(playlist.id)}`
                }
                target="_blank"
                rel="noopener noreferrer"
              >
                <SpotifyImage
                  images={playlist.images}
                  alt=""
                  width={64}
                  height={64}
                  sizes="(max-width: 1024px) 48px, 64px"
                  className={styles.playlistImage}
                  fallback={
                    <div className={styles.playlistPlaceholder}>
                      <MusicIcon />
                    </div>
                  }
                />
                <div className={styles.playlistInfo}>
                  <h3 className={styles.playlistName}>{playlist.name}</h3>
                  <p className={styles.playlistOwner}>{playlist.owner?.display_name}</p>
                </div>
              </a>
              <button
                className={styles.removeButton}
                aria-label={`Remover ${playlist.name} da biblioteca`}
                title="Remover da biblioteca"
                disabled={creation.isPending || Boolean(selectedPlaylist)}
                onClick={(event) => {
                  removalButtonRef.current = event.currentTarget
                  setRemovalNotice('')
                  setSelectedPlaylist(playlist)
                }}
              >
                <TrashIcon />
              </button>
            </div>
          ))}
        </div>
      )}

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
            {loading ? (
              <LoadingSpinner
                inline
                label="Carregando playlists..."
              />
            ) : (
              'Carregar mais'
            )}
          </button>
        </div>
      )}

      {showCreateModal && (
        <Dialog
          labelledBy={titleId}
          describedBy={descriptionId}
          className={styles.modalContent}
          initialFocusRef={nameRef}
          returnFocusRef={createButtonRef}
          dismissible={!creation.isPending}
          onClose={() => {
            if (!submitting.current) {
              setShowCreateModal(false)
            }
          }}
        >
          <button
            onClick={() => setShowCreateModal(false)}
            disabled={creation.isPending}
            aria-label="Fechar criação de playlist"
            className={styles.modalClose}
          >
            ×
          </button>

          <h2
            id={titleId}
            className={styles.modalTitle}
          >
            Dê um nome a sua playlist
          </h2>
          <p id={descriptionId}>Escolha um nome para criar sua playlist no Spotify.</p>

          <form
            noValidate
            onSubmit={createPlaylist}
            aria-busy={creation.isPending}
            className={styles.modalForm}
          >
            <label htmlFor={nameId}>Nome da playlist</label>
            <input
              id={nameId}
              ref={nameRef}
              type="text"
              value={newPlaylistName}
              onChange={(e) => {
                setNewPlaylistName(e.target.value)

                if (e.target.value.trim()) {
                  setNameInvalid(false)
                }
              }}
              placeholder="Minha playlist #1"
              aria-required="true"
              aria-invalid={nameInvalid || undefined}
              aria-describedby={nameInvalid ? nameErrorId : undefined}
              disabled={creation.isPending}
              className={styles.modalInput}
            />
            {nameInvalid && (
              <p
                id={nameErrorId}
                role="alert"
                className={styles.validationMessage}
              >
                Dê um nome à sua playlist para continuar.
              </p>
            )}

            <button
              type="submit"
              disabled={creation.isPending}
              className={styles.modalSubmitButton}
            >
              {creation.isPending ? (
                <LoadingSpinner
                  inline
                  label="Criando..."
                />
              ) : (
                'Criar'
              )}
            </button>
          </form>
        </Dialog>
      )}

      {selectedPlaylist && (
        <RemovePlaylistDialog
          playlist={selectedPlaylist}
          identity={identity}
          returnFocusRef={removalButtonRef}
          fallbackReturnFocusRef={createButtonRef}
          onClose={() => setSelectedPlaylist(null)}
          onRemoved={() => {
            setSelectedPlaylist(null)
            setRemovalNotice('Playlist removida da sua biblioteca.')
          }}
        />
      )}

      <Modal
        returnFocusRef={showCreateModal ? nameRef : createButtonRef}
        isOpen={modalState.isOpen}
        onClose={closeModal}
        title={modalState.title}
        message={modalState.message}
        type={modalState.type}
      />
    </div>
  )
}
