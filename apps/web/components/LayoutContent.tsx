'use client'
import React from 'react'
import AuthFeedback from './AuthFeedback'
import Sidebar from './Sidebar'
import SidebarSkeleton from './SidebarSkeleton'
import { useAuth } from '../hooks/useAuth'
import styles from '../app/layout.module.css'

export default function LayoutContent({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, loading, error, status, retry, retryAfter } = useAuth()

  if (error) {
    return (
      <AuthFeedback
        error={error}
        status={status}
        retry={retry}
        retryAfter={retryAfter}
      />
    )
  }

  if (!isAuthenticated && !loading) {
    return <>{children}</>
  }

  return (
    <div className={styles.layoutWrapper}>
      {loading ? <SidebarSkeleton /> : <Sidebar />}
      <main className={styles.mainContent}>{children}</main>
    </div>
  )
}
