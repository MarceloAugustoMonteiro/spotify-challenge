'use client'
import React, { useEffect, useState } from 'react'
import LoadingSpinner from './LoadingSpinner'
import { AuthError } from '../utils/apiRequest'

export default function QueryFeedback({
  error,
  retry,
  fetching = false
}: {
  error: Error
  retry: () => void
  fetching?: boolean
}) {
  const [now, setNow] = useState(Date.now())
  const retryAt = error instanceof AuthError ? error.retryAt : 0

  useEffect(() => {
    if (retryAt <= Date.now()) {
      return
    }

    const timer = setInterval(() => setNow(Date.now()), 1000)

    return () => clearInterval(timer)
  }, [retryAt])
  const seconds = Math.max(0, Math.ceil((retryAt - now) / 1000))

  return (
    <div role="alert">
      <p>
        {error instanceof AuthError
          ? error.message
          : 'Não foi possível carregar os dados. Verifique sua conexão e tente novamente.'}
      </p>
      <button
        onClick={retry}
        disabled={fetching || seconds > 0}
      >
        {fetching ? (
          <LoadingSpinner inline />
        ) : seconds ? (
          `Tentar novamente em ${seconds}s`
        ) : (
          'Tentar novamente'
        )}
      </button>
    </div>
  )
}
