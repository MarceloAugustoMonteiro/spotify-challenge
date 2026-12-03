'use client'
import React, { useEffect, useRef, type RefObject } from 'react'
import styles from './Dialog.module.css'

interface DialogProps {
  children: React.ReactNode
  labelledBy: string
  describedBy?: string
  onClose: () => void
  className: string
  dismissible?: boolean
  initialFocusRef?: RefObject<HTMLElement | null>
  returnFocusRef?: RefObject<HTMLElement | null>
}

export default function Dialog({
  children,
  labelledBy,
  describedBy,
  onClose,
  className,
  dismissible = true,
  initialFocusRef,
  returnFocusRef
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current!
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null

    const returnTarget = returnFocusRef?.current ?? previous

    dialog.showModal()
    initialFocusRef?.current?.focus()

    return () => {
      dialog.close()

      if (returnTarget?.isConnected) {
        returnTarget.focus()
      }
    }
  }, [initialFocusRef, returnFocusRef])

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-modal="true"
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      onCancel={(event) => {
        event.preventDefault()

        if (dismissible) {
          onClose()
        }
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && dismissible) {
          onClose()
        }
      }}
    >
      <div className={className}>{children}</div>
    </dialog>
  )
}
