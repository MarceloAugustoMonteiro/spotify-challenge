'use client'
import { useState, useEffect, useCallback } from 'react'

const API = process.env.NEXT_PUBLIC_API_BASE_URL!

export type AuthStatus =
  | 'checking'
  | 'authenticated'
  | 'unauthenticated'
  | 'blocked'
  | 'unavailable'

export function useAuth() {
  const [status, setStatus] = useState<AuthStatus>('checking')
  const [error, setError] = useState<string | null>(null)
  const [retryAfter, setRetryAfter] = useState(0)
  const [attempt, setAttempt] = useState(0)

  const retry = useCallback(() => {
    if (Date.now() >= retryAfter) {
      setAttempt((value) => value + 1)
    }
  }, [retryAfter])

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 12_000)

    setStatus('checking')
    setError(null)

    async function checkAuth() {
      try {
        const res = await fetch(`${API}/api/me`, {
          credentials: 'include',
          cache: 'no-store',
          signal: controller.signal
        })

        if (!active) {
          return
        }

        if (res.ok) {
          setStatus('authenticated')

          return
        }

        if (res.status === 401) {
          setStatus('unauthenticated')

          return
        }

        if (res.status === 403) {
          const data = await res.json().catch(() => ({}))

          if (!active) {
            return
          }

          setStatus('blocked')
          setError(
            data.error === 'spotify_owner_premium_required'
              ? 'O acesso ao Spotify está indisponível porque o responsável por este aplicativo não possui uma assinatura Spotify Premium ativa. A assinatura precisa estar ativa na conta do responsável; o Premium dos visitantes não libera o acesso. Se a assinatura foi ativada recentemente, a liberação pode levar algumas horas.'
              : 'O Spotify não autorizou o acesso deste aplicativo à sua conta. Verifique as permissões e os usuários autorizados do aplicativo.'
          )

          return
        }

        if (res.status === 429) {
          const raw = res.headers?.get('Retry-After')
          const until =
            raw && /^\d+$/.test(raw) ? Date.now() + Number(raw) * 1000 : Date.parse(raw ?? '')

          setRetryAfter(Number.isFinite(until) ? until : Date.now() + 30_000)
          setError(
            'O limite de consultas ao Spotify foi atingido. Aguarde antes de tentar novamente.'
          )
        } else {
          setError('Não foi possível verificar sua sessão agora. Tente novamente em instantes.')
        }

        setStatus('unavailable')
      } catch {
        if (active) {
          setStatus('unavailable')
          setError(
            'Não foi possível verificar sua sessão. Verifique sua conexão e tente novamente.'
          )
        }
      } finally {
        clearTimeout(timeout)
      }
    }

    checkAuth()

    return () => {
      active = false
      clearTimeout(timeout)
      controller.abort()
    }
  }, [attempt])

  return {
    isAuthenticated: status === 'authenticated',
    loading: status === 'checking',
    status,
    error,
    retry,
    retryAfter
  }
}
