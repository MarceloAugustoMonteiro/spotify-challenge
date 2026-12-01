'use client'
import React, { useEffect, useState } from 'react'
import type { AuthStatus } from '../hooks/useAuth'
import styles from '../app/page.module.css'

export default function AuthFeedback({
  error,
  status,
  retry,
  retryAfter
}: {
  error: string
  status: AuthStatus
  retry: () => void
  retryAfter: number
}) {
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    if (retryAfter <= Date.now()) {
      return
    }

    const timer = setInterval(() => setNow(Date.now()), 1000)

    return () => clearInterval(timer)
  }, [retryAfter])
  const waiting = Math.max(0, Math.ceil((retryAfter - now) / 1000))

  return (
    <div className={styles.container}>
      <div
        role="alert"
        className={styles.errorMessage}
      >
        <strong>
          {status === 'blocked'
            ? 'Acesso ao Spotify bloqueado'
            : 'Verificação de sessão indisponível'}
        </strong>
        <p>{error}</p>
      </div>
      <button
        className={styles.loginButton}
        onClick={retry}
        disabled={waiting > 0}
      >
        {waiting > 0 ? `Tentar novamente em ${waiting}s` : 'Tentar novamente'}
      </button>
    </div>
  )
}
