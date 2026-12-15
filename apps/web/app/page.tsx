'use client'
import AuthFeedback from '../components/AuthFeedback'
import React from 'react'
import styles from './page.module.css'
import { useAuth } from '../hooks/useAuth'
import MusicDiary from './MusicDiary'
import Logo from '../components/Logo'

const API = process.env.NEXT_PUBLIC_API_BASE_URL!

function LoginScreen() {
  function login() {
    window.location.href = `${API}/auth/login`
  }

  return (
    <div className={styles.container}>
      <Logo />

      <p className={styles.description}>Entre com sua conta Spotify clicando no botão abaixo</p>
      <button
        onClick={login}
        className={styles.loginButton}
      >
        Entrar
      </button>
    </div>
  )
}

export default function Home() {
  const { isAuthenticated, identity, loading, error, status, retry, retryAfter } = useAuth()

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

  if (loading) {
    return null
  }

  return isAuthenticated ? (
    <MusicDiary
      identity={identity}
      enabled
    />
  ) : (
    <LoginScreen />
  )
}
