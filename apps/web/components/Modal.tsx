'use client'
import React, { useId, useRef, type RefObject } from 'react'
import Dialog from './Dialog'
import styles from './Modal.module.css'

interface ModalProps {
  isOpen: boolean
  onClose: () => void
  title: string
  message: string
  type?: 'success' | 'error' | 'info'
  returnFocusRef?: RefObject<HTMLElement | null>
}

export default function Modal({
  isOpen,
  onClose,
  title,
  message,
  type = 'info',
  returnFocusRef
}: ModalProps) {
  const titleId = useId()
  const messageId = useId()
  const confirmRef = useRef<HTMLButtonElement>(null)

  if (!isOpen) {
    return null
  }

  const getIcon = () => {
    switch (type) {
      case 'success':
        return '✓'
      case 'error':
        return '✕'
      default:
        return 'ℹ'
    }
  }

  return (
    <Dialog
      labelledBy={titleId}
      describedBy={messageId}
      onClose={onClose}
      initialFocusRef={confirmRef}
      returnFocusRef={returnFocusRef}
      className={styles.modalContent}
    >
      <button
        onClick={onClose}
        aria-label="Fechar mensagem"
        className={styles.modalClose}
      >
        ×
      </button>

      <div
        aria-hidden="true"
        className={`${styles.modalIcon} ${styles[type]}`}
      >
        {getIcon()}
      </div>

      <h2
        id={titleId}
        className={styles.modalTitle}
      >
        {title}
      </h2>
      <p
        id={messageId}
        className={styles.modalMessage}
      >
        {message}
      </p>

      <button
        onClick={onClose}
        ref={confirmRef}
        className={styles.modalButton}
      >
        OK
      </button>
    </Dialog>
  )
}
