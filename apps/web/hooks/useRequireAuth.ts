'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from './useAuth'

export function useRequireAuth() {
  const auth = useAuth()
  const { isAuthenticated, loading, error } = auth
  const router = useRouter()

  useEffect(() => {
    if (!loading && !isAuthenticated && !error) {
      router.push('/')
    }
  }, [isAuthenticated, loading, error, router])

  return auth
}
