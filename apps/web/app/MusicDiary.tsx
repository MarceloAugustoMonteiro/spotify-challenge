'use client'
import { useId } from 'react'
import { useRecentlyPlayed } from '../hooks/useSpotify'
import { AuthError } from '../utils/apiRequest'
import { groupRecentPlays, type DiaryEntry } from '../utils/musicDiary'
import { MusicIcon } from '../components/icons'
import QueryFeedback from '../components/QueryFeedback'
import LoadingSpinner from '../components/LoadingSpinner'
import SpotifyImage from '../components/SpotifyImage'
import MusicDiarySkeleton from './MusicDiarySkeleton'
import styles from './MusicDiary.module.css'

const API = process.env.NEXT_PUBLIC_API_BASE_URL!

function ListeningEntry({ entry }: { entry: DiaryEntry }) {
  const track = entry.track
  const content = (
    <>
      <SpotifyImage
        images={track.album?.images}
        className={styles.cover}
        alt=""
        width={56}
        height={56}
        sizes="(max-width: 1024px) 48px, 56px"
        fallback={
          <span className={styles.placeholder}>
            <MusicIcon />
          </span>
        }
      />
      <div className={styles.trackInfo}>
        <p
          className={styles.trackName}
          title={track.name}
        >
          {track.name}
        </p>
        <p className={styles.artists}>{track.artists.map((artist) => artist.name).join(', ')}</p>
      </div>
    </>
  )

  return (
    <li className={styles.entry}>
      <time
        className={styles.time}
        dateTime={entry.playedAt}
      >
        {entry.time}
      </time>
      {track.external_urls?.spotify ? (
        <a
          className={styles.trackLink}
          href={track.external_urls.spotify}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Abrir ${track.name} no Spotify`}
        >
          {content}
        </a>
      ) : (
        <div className={styles.trackLink}>{content}</div>
      )}
    </li>
  )
}

export default function MusicDiary({ identity, enabled }: { identity?: string; enabled: boolean }) {
  const query = useRecentlyPlayed(identity, enabled)
  const groups = groupRecentPlays(query.items)
  const headingId = useId()
  const needsPermission =
    query.error instanceof AuthError && query.error.code === 'spotify_history_permission_required'

  return (
    <section
      className={styles.container}
      aria-labelledby={headingId}
    >
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Music Diary</p>
          <h1
            id={headingId}
            className={styles.title}
          >
            Seu diário musical
          </h1>
          <p className={styles.subtitle}>
            Até 50 reproduções recentes no Spotify, uma música de cada vez.
          </p>
        </div>
        {!query.error && (
          <button
            className={styles.action}
            onClick={query.retry}
            disabled={!enabled || query.isFetching || query.isPending}
            aria-label="Atualizar histórico"
          >
            {query.isFetching && !query.isPending ? (
              <LoadingSpinner
                inline
                label="Atualizando histórico..."
              />
            ) : (
              'Atualizar'
            )}
          </button>
        )}
      </header>

      {query.error && (
        <div className={styles.feedback}>
          {needsPermission ? (
            <div role="alert">
              <p>{query.error.message}</p>
              <a
                className={styles.action}
                href={`${API}/auth/login`}
              >
                Autorizar histórico
              </a>
            </div>
          ) : (
            <QueryFeedback
              error={query.error}
              retry={query.retry}
              fetching={query.isFetching}
            />
          )}
        </div>
      )}

      {query.isPending && !query.error && <MusicDiarySkeleton />}
      {!query.isPending && !query.error && groups.length === 0 && (
        <div className={styles.emptyState}>
          <MusicIcon />
          <h2>Seu diário ainda está em branco</h2>
          <p>Ouça algumas músicas no Spotify e atualize o histórico para começar.</p>
        </div>
      )}
      {groups.map((group) => (
        <section
          className={styles.day}
          key={group.date}
          aria-label={group.label}
        >
          <h2 className={styles.dayTitle}>{group.label}</h2>
          <ol className={styles.entries}>
            {group.entries.map((entry, index) => (
              <ListeningEntry
                key={`${entry.playedAt}-${index}`}
                entry={entry}
              />
            ))}
          </ol>
        </section>
      ))}
    </section>
  )
}
