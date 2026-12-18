'use client'
import React, { useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import styles from './Sidebar.module.css'
import { HomeIcon, ArtistsIcon, PlaylistsIcon, ProfileIcon, MenuIcon, CloseIcon } from './icons'
import Logo from './Logo'

export default function Sidebar() {
  const pathname = usePathname()
  const [isOpen, setIsOpen] = useState(false)
  const sidebarId = useId()
  const menuRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!isOpen) {
      return
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setIsOpen(false)
        menuRef.current?.focus()
      }
    }
    const handleResize = () => {
      if (window.innerWidth > 1024) {
        setIsOpen(false)
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    window.addEventListener('resize', handleResize)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('resize', handleResize)
    }
  }, [isOpen])

  const navItems = [
    { name: 'Home', path: '/', icon: HomeIcon },
    { name: 'Artistas', path: '/top-artists', icon: ArtistsIcon },
    { name: 'Playlists', path: '/playlists', icon: PlaylistsIcon },
    { name: 'Perfil', path: '/profile', icon: ProfileIcon }
  ]

  const handleLinkClick = () => {
    setIsOpen(false)
  }

  const closeMenu = () => {
    setIsOpen(false)
    menuRef.current?.focus()
  }

  return (
    <>
      <header className={styles.mobileHeader}>
        <div className={styles.mobileHeaderLogo}>
          <Logo />
        </div>

        <button
          ref={menuRef}
          type="button"
          className={styles.menuButton}
          onClick={() => setIsOpen((open) => !open)}
          aria-label={isOpen ? 'Fechar menu' : 'Abrir menu'}
          aria-expanded={isOpen}
          aria-controls={sidebarId}
        >
          {isOpen ? <CloseIcon /> : <MenuIcon />}
        </button>
      </header>

      <div
        className={`${styles.overlay} ${isOpen ? styles.overlayOpen : ''}`}
        onClick={closeMenu}
        aria-hidden="true"
      />

      <aside
        id={sidebarId}
        className={`${styles.sidebar} ${isOpen ? styles.sidebarOpen : ''}`}
      >
        <div className={styles.logo}>
          <Logo />
        </div>

        <nav
          className={styles.nav}
          aria-label="Navegação principal"
        >
          {navItems.map((item) => {
            const isActive = pathname === item.path
            const IconComponent = item.icon

            return (
              <Link
                key={item.path}
                href={item.path}
                onClick={handleLinkClick}
                aria-current={isActive ? 'page' : undefined}
                className={`${styles.navLink} ${isActive ? styles.active : ''}`}
              >
                <span className={styles.navIcon}>
                  <IconComponent color={isActive ? '#FFFFFF' : '#949EA2'} />
                </span>
                {item.name}
              </Link>
            )
          })}
        </nav>
      </aside>
    </>
  )
}
