import { SkeletonBlock, SkeletonRegion } from '../../components/skeletons/Skeleton'
import styles from './page.module.css'

export default function PlaylistsSkeleton({ page = false }: { page?: boolean }) {
  const list = (
    <SkeletonRegion label="Carregando playlists...">
      <div className={styles.playlistsList}>
        {Array.from({ length: 6 }, (_, index) => (
          <div
            key={index}
            className={`${styles.playlistCard} ${styles.skeletonCard}`}
          >
            <SkeletonBlock className={styles.playlistImage} />
            <div className={styles.playlistInfo}>
              <SkeletonBlock className={styles.skeletonName} />
              <SkeletonBlock className={styles.skeletonDetail} />
            </div>
          </div>
        ))}
      </div>
    </SkeletonRegion>
  )

  if (!page) {
    return list
  }

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <div className={styles.headerContent}>
          <h1 className={styles.title}>Minhas Playlists</h1>
          <p className={styles.subtitle}>Sua coleção pessoal de playlists</p>
        </div>
        <span
          aria-hidden="true"
          className={`${styles.createButton} ${styles.skeletonAction}`}
        >
          Criar playlist
        </span>
      </header>
      {list}
    </div>
  )
}
