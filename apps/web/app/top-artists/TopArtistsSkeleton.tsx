import { SkeletonBlock, SkeletonRegion } from '../../components/skeletons/Skeleton'
import styles from './page.module.css'

export default function TopArtistsSkeleton({ page = false }: { page?: boolean }) {
  const list = (
    <SkeletonRegion label="Carregando artistas...">
      <div className={styles.artistsList}>
        {Array.from({ length: 6 }, (_, index) => (
          <div
            key={index}
            className={`${styles.artistCard} ${styles.skeletonCard}`}
          >
            <SkeletonBlock className={styles.artistImage} />
            <SkeletonBlock className={styles.skeletonName} />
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
        <h1 className={styles.title}>Top Artistas</h1>
        <p className={styles.subtitle}>Aqui você encontra seus artistas preferidos</p>
      </header>
      {list}
    </div>
  )
}
