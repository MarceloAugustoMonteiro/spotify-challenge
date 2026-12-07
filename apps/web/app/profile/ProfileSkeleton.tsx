import { SkeletonBlock, SkeletonRegion } from '../../components/skeletons/Skeleton'
import styles from './page.module.css'

export default function ProfileSkeleton() {
  return (
    <SkeletonRegion label="Carregando perfil...">
      <div className={styles.container}>
        <SkeletonBlock className={styles.profileImage} />
        <span
          aria-hidden="true"
          className={styles.profileName}
        />
        <SkeletonBlock className={`${styles.logoutButton} ${styles.skeletonButton}`}>
          Sair
        </SkeletonBlock>
      </div>
    </SkeletonRegion>
  )
}
