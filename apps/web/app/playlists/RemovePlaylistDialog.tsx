'use client'
import { useId, useRef, type RefObject } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import Dialog from '../../components/Dialog'
import LoadingSpinner from '../../components/LoadingSpinner'
import QueryFeedback from '../../components/QueryFeedback'
import { SESSION_KEY } from '../../hooks/useAuth'
import type { Playlist } from '../../hooks/useSpotify'
import { AuthError, remove } from '../../utils/apiRequest'
import styles from './page.module.css'

interface RemovePlaylistDialogProps {
  playlist: Playlist
  identity: string | undefined
  returnFocusRef: RefObject<HTMLButtonElement | null>
  fallbackReturnFocusRef: RefObject<HTMLButtonElement | null>
  onClose: () => void
  onRemoved: () => void
}

export default function RemovePlaylistDialog({
  playlist,
  identity,
  returnFocusRef,
  fallbackReturnFocusRef,
  onClose,
  onRemoved
}: RemovePlaylistDialogProps) {
  const client = useQueryClient()
  const cancelRef = useRef<HTMLButtonElement>(null)
  const submitting = useRef(false)
  const titleId = useId()
  const descriptionId = useId()
  const removal = useMutation({
    retry: false,
    networkMode: 'always',

    mutationFn: () => remove(`/api/playlists/${encodeURIComponent(playlist.id)}`),

    onSuccess: async () => {
      await client.resetQueries({ queryKey: ['playlists', identity], exact: true })
      onRemoved()
    },

    onError: (error) => {
      if (error instanceof AuthError && error.status === 401) {
        client.setQueryData(SESSION_KEY, { authenticated: false })
      }
    }
  })
  const confirm = async () => {
    if (
      submitting.current ||
      (removal.error instanceof AuthError && removal.error.retryAt > Date.now())
    ) {
      return
    }

    submitting.current = true

    try {
      await removal.mutateAsync()
    } catch {
      // Keep the confirmation open; only an explicit action may repeat the request.
    } finally {
      submitting.current = false
    }
  }
  const error = removal.error
    ? removal.error instanceof AuthError
      ? removal.error
      : new AuthError(
          0,
          0,
          'Não foi possível confirmar a remoção. Verifique sua conexão e sua biblioteca no Spotify antes de tentar novamente.'
        )
    : null

  return (
    <Dialog
      labelledBy={titleId}
      describedBy={descriptionId}
      className={styles.modalContent}
      initialFocusRef={cancelRef}
      returnFocusRef={returnFocusRef}
      fallbackReturnFocusRef={fallbackReturnFocusRef}
      dismissible={!removal.isPending}
      onClose={() => {
        if (!submitting.current) {
          onClose()
        }
      }}
    >
      <div aria-busy={removal.isPending}>
        <h2
          id={titleId}
          className={styles.modalTitle}
        >
          Remover da biblioteca?
        </h2>
        <p
          id={descriptionId}
          className={styles.removalDescription}
        >
          A playlist <strong>{playlist.name}</strong> será removida da sua biblioteca. Ela
          continuará disponível para outros seguidores.
        </p>
        <div className={styles.removalActions}>
          <button
            ref={cancelRef}
            className={styles.cancelButton}
            disabled={removal.isPending}
            onClick={onClose}
          >
            Cancelar
          </button>
          {!error && (
            <button
              className={styles.modalSubmitButton}
              disabled={removal.isPending}
              onClick={confirm}
            >
              {removal.isPending ? (
                <LoadingSpinner
                  inline
                  label="Removendo..."
                />
              ) : (
                'Remover'
              )}
            </button>
          )}
        </div>
        {error && (
          <div className={styles.removalError}>
            <QueryFeedback
              error={error}
              retry={confirm}
              fetching={removal.isPending}
            />
          </div>
        )}
      </div>
    </Dialog>
  )
}
