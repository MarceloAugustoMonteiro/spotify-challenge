'use client'
import { useState, useEffect } from 'react'

const API = process.env.NEXT_PUBLIC_API_BASE_URL!

export function useAuth() {
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function checkAuth() {
      try {
        const res = await fetch(`${API}/api/me`, { 
          credentials: 'include',
          cache: 'no-store'
        })
        setIsAuthenticated(res.ok)
        if (res.status === 403) {
          const data = await res.json()
          if (data.error === 'spotify_owner_premium_required') {
            setError('O acesso ao Spotify está indisponível porque o responsável por este aplicativo não possui uma assinatura Spotify Premium ativa. A assinatura precisa estar ativa na conta do responsável; o Premium dos visitantes não libera o acesso. Se a assinatura foi ativada recentemente, a liberação pode levar algumas horas.')
          }
        }
      } catch (error) {
        setIsAuthenticated(false)
      } finally {
        setLoading(false)
      }
    }
    
    checkAuth()
  }, [])

  return { isAuthenticated, loading, error }
}

