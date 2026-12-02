'use client'
import { useCallback, useEffect, useRef } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'

const API = process.env.NEXT_PUBLIC_API_BASE_URL!

export type AuthStatus =
  | 'checking'
  | 'authenticated'
  | 'unauthenticated'
  | 'blocked'
  | 'unavailable'

export const SESSION_KEY = ['session'] as const
const PROFILE_KEY = ['profile'] as const

interface Profile {
  id: string
  display_name: string | null
  images?: { url: string }[]
}
interface Session {
  authenticated: boolean
  identity?: string
  expiresAt?: number
}

class AuthError extends Error {
  constructor(
    public status: number,
    public retryAt: number,
    message: string
  ) {
    super(message)
  }
}

async function read<T>(path: string, signal: AbortSignal): Promise<T> {
  const controller = new AbortController()
  const abort = () => controller.abort()

  signal.addEventListener('abort', abort, { once: true })

  if (signal.aborted) {
    controller.abort()
  }

  const timer = setTimeout(abort, 12_000)

  try {
    const response = await fetch(`${API}${path}`, {
      credentials: 'include',
      cache: 'no-store',
      signal: controller.signal
    })

    if (response.ok) {
      return await response.json()
    }

    const body = await response.json().catch(() => ({}))
    const raw = response.headers?.get('Retry-After')
    const until = raw && /^\d+$/.test(raw) ? Date.now() + Number(raw) * 1000 : Date.parse(raw ?? '')
    const message =
      response.status === 403
        ? body.error === 'spotify_owner_premium_required'
          ? 'O acesso ao Spotify está indisponível porque o responsável por este aplicativo não possui uma assinatura Spotify Premium ativa. A assinatura precisa estar ativa na conta do responsável; o Premium dos visitantes não libera o acesso. Se a assinatura foi ativada recentemente, a liberação pode levar algumas horas.'
          : 'O Spotify não autorizou o acesso deste aplicativo à sua conta. Verifique as permissões e os usuários autorizados do aplicativo.'
        : response.status === 429
          ? 'O limite de consultas ao Spotify foi atingido. Aguarde antes de tentar novamente.'
          : 'Não foi possível verificar sua sessão agora. Verifique sua conexão e tente novamente.'

    throw new AuthError(
      response.status,
      response.status === 429 ? (Number.isFinite(until) ? until : Date.now() + 30_000) : 0,
      message
    )
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', abort)
  }
}

function canRefetch(query: { state: { error: Error | null } }) {
  return !(query.state.error instanceof AuthError && query.state.error.retryAt > Date.now())
}

export function useAuth() {
  const client = useQueryClient()
  const session = useQuery({
    queryKey: SESSION_KEY,
    queryFn: ({ signal }) => read<Session>('/auth/session', signal),
    staleTime: 30_000,
    refetchInterval: (query) =>
      query.state.error instanceof AuthError
        ? Math.max(60_000, query.state.error.retryAt - Date.now())
        : 60_000,
    refetchOnWindowFocus: canRefetch,
    refetchOnMount: canRefetch,
    retryOnMount: false,
    retry: false
  })

  const profile = useQuery({
    queryKey: [...PROFILE_KEY, session.data?.identity],
    queryFn: ({ signal }) => read<Profile>('/api/me', signal),
    enabled: session.data?.authenticated === true && !session.error,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    refetchOnMount: canRefetch,
    retryOnMount: false,
    retry: false
  })

  const failure = session.error ?? profile.error
  const unauthorized = failure instanceof AuthError && failure.status === 401
  const signedOut = (session.data?.authenticated === false && !session.error) || unauthorized

  useEffect(() => {
    if (!signedOut) {
      return
    }

    void client
      .cancelQueries({ predicate: (query) => query.queryKey[0] !== 'session' })
      .then(() => {
        client.removeQueries({ predicate: (query) => query.queryKey[0] !== 'session' })
      })

    if (unauthorized) {
      client.setQueryData(SESSION_KEY, { authenticated: false })
    }
  }, [client, signedOut, unauthorized])

  const identity = useRef(session.data?.identity)

  useEffect(() => {
    if (identity.current && session.data?.identity && identity.current !== session.data.identity) {
      void client
        .cancelQueries({
          predicate: (query) =>
            query.queryKey[0] !== 'session' && query.queryKey[1] !== session.data.identity
        })
        .then(() => {
          client.removeQueries({
            predicate: (query) =>
              query.queryKey[0] !== 'session' && query.queryKey[1] !== session.data.identity
          })
        })
    }

    identity.current = session.data?.identity
  }, [client, session.data?.identity])

  const status: AuthStatus = signedOut
    ? 'unauthenticated'
    : failure
      ? failure instanceof AuthError && failure.status === 403
        ? 'blocked'
        : 'unavailable'
      : session.isPending || profile.isPending
        ? 'checking'
        : 'authenticated'

  const retryAfter = failure instanceof AuthError ? failure.retryAt : 0
  const retry = useCallback(() => {
    if (Date.now() < retryAfter) {
      return
    }

    if (session.error || !session.data) {
      void session.refetch()
    } else {
      void profile.refetch()
    }
  }, [retryAfter, session, profile])

  const logout = useCallback(async () => {
    const response = await fetch(`${API}/auth/logout`, { method: 'POST', credentials: 'include' })

    if (!response.ok) {
      throw new Error('logout_failed')
    }

    await client.cancelQueries()
    client.setQueryData(SESSION_KEY, { authenticated: false })
    client.removeQueries({ predicate: (query) => query.queryKey[0] !== 'session' })
    client.getMutationCache().clear()
  }, [client])

  return {
    isAuthenticated: status === 'authenticated',
    loading: status === 'checking',
    status,
    error:
      failure && !signedOut
        ? failure instanceof AuthError
          ? failure.message
          : 'Não foi possível verificar sua sessão. Verifique sua conexão e tente novamente.'
        : null,
    retry,
    retryAfter,
    profile: signedOut ? undefined : profile.data,
    logout
  }
}
