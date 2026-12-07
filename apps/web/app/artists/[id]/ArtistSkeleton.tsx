import { SkeletonBlock, SkeletonRegion } from '../../../components/skeletons/Skeleton'
import styles from './page.module.css'

export function ArtistHeaderSkeleton() {
  return (
    <SkeletonRegion label="Carregando informações do artista...">
      <div className={styles.header}>
        <SkeletonBlock className={styles.skeletonBack} />
        <SkeletonBlock className={styles.artistImage} />
        <div className={styles.artistInfo}>
          <SkeletonBlock className={styles.skeletonArtistName} />
          <SkeletonBlock className={styles.skeletonFollowers} />
        </div>
      </div>
    </SkeletonRegion>
  )
}

export function AlbumsSkeleton() {
  return (
    <SkeletonRegion label="Carregando álbuns...">
      <div className={styles.albumsList}>
        {Array.from({ length: 6 }, (_, index) => (
          <div
            key={index}
            className={`${styles.albumCard} ${styles.skeletonCard}`}
          >
            <SkeletonBlock className={styles.albumImage} />
            <div className={styles.albumInfo}>
              <SkeletonBlock className={styles.skeletonName} />
              <SkeletonBlock className={styles.skeletonDetail} />
            </div>
          </div>
        ))}
      </div>
    </SkeletonRegion>
  )
}

export function ArtistPageSkeleton() {
  return (
    <div className={styles.container}>
      <ArtistHeaderSkeleton />
      <AlbumsSkeleton />
    </div>
  )
}
