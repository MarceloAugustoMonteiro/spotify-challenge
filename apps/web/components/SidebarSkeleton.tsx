import { SkeletonBlock, SkeletonRegion } from './skeletons/Skeleton'
import styles from './Sidebar.module.css'

export default function SidebarSkeleton() {
  return (
    <SkeletonRegion label="Carregando menu...">
      <header className={styles.mobileHeader}>
        <div className={styles.mobileHeaderLogo}>
          <SkeletonBlock className={styles.skeletonLogo} />
        </div>
        <SkeletonBlock className={`${styles.menuButton} ${styles.skeletonMenu}`} />
      </header>
      <aside className={styles.sidebar}>
        <div className={styles.logo}>
          <SkeletonBlock className={styles.skeletonLogo} />
        </div>
        <div className={styles.nav}>
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className={`${styles.navLink} ${styles.skeletonItem}`}
            >
              <SkeletonBlock className={styles.skeletonIcon} />
              <SkeletonBlock className={styles.skeletonLabel} />
            </div>
          ))}
        </div>
      </aside>
    </SkeletonRegion>
  )
}
