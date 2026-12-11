import { SkeletonBlock, SkeletonRegion } from '../components/skeletons/Skeleton'
import styles from './MusicDiary.module.css'

export default function MusicDiarySkeleton() {
  return (
    <SkeletonRegion label="Carregando diário musical...">
      <SkeletonBlock className={styles.skeletonDate} />
      <div className={styles.entries}>
        {Array.from({ length: 6 }, (_, index) => (
          <div
            key={index}
            className={styles.entry}
          >
            <SkeletonBlock className={styles.skeletonTime} />
            <div className={styles.trackLink}>
              <SkeletonBlock className={styles.cover} />
              <div className={styles.trackInfo}>
                <SkeletonBlock className={styles.skeletonTitle} />
                <SkeletonBlock className={styles.skeletonArtist} />
              </div>
            </div>
          </div>
        ))}
      </div>
    </SkeletonRegion>
  )
}
