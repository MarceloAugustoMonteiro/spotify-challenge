'use client'
import ProfileSkeleton from './ProfileSkeleton'
import LoadingSpinner from '../../components/LoadingSpinner'
import AuthFeedback from '../../components/AuthFeedback'
import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useRequireAuth } from '../../hooks/useRequireAuth'
import { useModal } from '../../hooks/useModal'
import Modal from '../../components/Modal'
import styles from './page.module.css'

export default function ProfilePage() {
  const router = useRouter()
  const {
    isAuthenticated,
    loading: authLoading,
    error: authError,
    status,
    retry,
    retryAfter,
    profile,
    logout
  } = useRequireAuth()
  const { modalState, showError, closeModal } = useModal()
  const [isLoggingOut, setIsLoggingOut] = useState(false)

  const handleLogout = async () => {
    if (isLoggingOut) {
      return
    }

    setIsLoggingOut(true)

    try {
      await logout()
      router.replace('/')
    } catch (error) {
      console.error('Logout error:', error)
      showError('Erro', 'Ocorreu um erro ao tentar deslogar. Tente novamente.')
      setIsLoggingOut(false)
    }
  }

  if (authError) {
    return (
      <AuthFeedback
        error={authError}
        status={status}
        retry={retry}
        retryAfter={retryAfter}
      />
    )
  }

  if (authLoading) {
    return <ProfileSkeleton />
  }

  if (!isAuthenticated) {
    return null
  }

  if (!profile) {
    return (
      <div className={styles.errorContainer}>
        <p className={styles.errorMessage}>Erro ao carregar perfil</p>
        <button
          onClick={() => router.push('/')}
          className={styles.errorLink}
        >
          Voltar para home
        </button>
      </div>
    )
  }

  return (
    <div className={styles.container}>
      {profile.images?.[0] ? (
        <img
          src={profile.images[0].url}
          alt={profile.display_name ?? 'Perfil'}
          width={128}
          height={128}
          className={styles.profileImage}
        />
      ) : (
        <div
          className={styles.profileImage}
          aria-hidden="true"
        />
      )}

      <h1 className={styles.profileName}>{profile.display_name}</h1>

      <button
        onClick={handleLogout}
        className={styles.logoutButton}
        disabled={isLoggingOut}
      >
        {isLoggingOut ? (
          <LoadingSpinner
            inline
            label="Saindo..."
          />
        ) : (
          'Sair'
        )}
      </button>

      <Modal
        isOpen={modalState.isOpen}
        onClose={closeModal}
        title={modalState.title}
        message={modalState.message}
        type={modalState.type}
      />
    </div>
  )
}
