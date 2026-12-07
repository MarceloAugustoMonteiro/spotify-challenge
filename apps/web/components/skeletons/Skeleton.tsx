import React from 'react'
import styles from './Skeleton.module.css'

export function SkeletonBlock({
  className = '',
  children
}: {
  className?: string
  children?: React.ReactNode
}) {
  return (
    <span
      aria-hidden="true"
      className={`${styles.block} ${className}`}
    >
      {children}
    </span>
  )
}

export function SkeletonRegion({
  label,
  children,
  className
}: {
  label: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <div
      role="status"
      className={className}
    >
      <span className={styles.srOnly}>{label}</span>
      <div aria-hidden="true">{children}</div>
    </div>
  )
}
