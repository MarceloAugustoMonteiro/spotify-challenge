import React from 'react'
import styles from './LoadingSpinner.module.css'

interface LoadingSpinnerProps {
  label?: string
  inline?: boolean
}

export default function LoadingSpinner({
  label = 'Carregando...',
  inline = false
}: LoadingSpinnerProps) {
  return (
    <span
      role="status"
      className={inline ? styles.inline : styles.container}
    >
      <span
        aria-hidden="true"
        className={styles.spinner}
      />
      <span className={styles.srOnly}>{label}</span>
    </span>
  )
}
