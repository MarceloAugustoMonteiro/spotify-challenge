import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Sidebar from '../Sidebar'
import styles from '../Sidebar.module.css'

const mockPathname = vi.fn()

vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname()
}))

const routes = [
  { name: 'Home', path: '/' },
  { name: 'Artistas', path: '/top-artists' },
  { name: 'Playlists', path: '/playlists' },
  { name: 'Perfil', path: '/profile' }
]

describe('Sidebar Component', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockPathname.mockReturnValue('/')
  })

  it('renders the navigation links with their destinations', () => {
    render(<Sidebar />)

    for (const { name, path } of routes) {
      expect(screen.getByRole('link', { name })).toHaveAttribute('href', path)
    }
  })

  it.each(routes)('marks only $name as active at $path', ({ name, path }) => {
    mockPathname.mockReturnValue(path)
    render(<Sidebar />)
    const activeLink = screen.getByRole('link', { name })
    const activeLinks = screen
      .getAllByRole('link')
      .filter((link) => link.classList.contains(styles.active))

    expect(activeLinks).toEqual([activeLink])
  })

  it('does not mark a link as active for an unknown route', () => {
    mockPathname.mockReturnValue('/unknown-route')
    render(<Sidebar />)

    for (const link of screen.getAllByRole('link')) {
      expect(link).not.toHaveClass(styles.active)
    }
  })

  it('renders the Spotify logo in the mobile header and sidebar', () => {
    render(<Sidebar />)

    expect(screen.getAllByRole('img', { name: 'Spotify Logo' })).toHaveLength(2)
  })

  it('opens, closes, and reopens through the menu button while preserving the active link', async () => {
    const user = userEvent.setup()

    mockPathname.mockReturnValue('/playlists')
    const { container } = render(<Sidebar />)
    const sidebar = screen.getByRole('complementary')
    const menu = screen.getByRole('button', { name: 'Menu' })
    const activeLink = screen.getByRole('link', { name: 'Playlists' })

    expect(sidebar).not.toHaveClass(styles.sidebarOpen)
    expect(container.getElementsByClassName(styles.overlay)).toHaveLength(0)
    expect(activeLink).toHaveClass(styles.active)

    await user.click(menu)

    expect(sidebar).toHaveClass(styles.sidebarOpen)
    expect(container.getElementsByClassName(styles.overlay)).toHaveLength(1)
    expect(activeLink).toHaveClass(styles.active)

    await user.click(menu)

    expect(sidebar).not.toHaveClass(styles.sidebarOpen)
    expect(container.getElementsByClassName(styles.overlay)).toHaveLength(0)
    expect(activeLink).toHaveClass(styles.active)

    await user.click(menu)

    expect(sidebar).toHaveClass(styles.sidebarOpen)
    expect(container.getElementsByClassName(styles.overlay)).toHaveLength(1)
    expect(activeLink).toHaveClass(styles.active)
  })

  it.each(['overlay', 'link'])('closes the mobile sidebar through the %s', async (target) => {
    const user = userEvent.setup()
    const { container } = render(<Sidebar />)
    const sidebar = screen.getByRole('complementary')

    await user.click(screen.getByRole('button', { name: 'Menu' }))

    expect(sidebar).toHaveClass(styles.sidebarOpen)
    expect(container.getElementsByClassName(styles.overlay)).toHaveLength(1)

    const closeTarget =
      target === 'overlay'
        ? container.getElementsByClassName(styles.overlay)[0]
        : screen.getByRole('link', { name: 'Home' })

    await user.click(closeTarget)

    expect(sidebar).not.toHaveClass(styles.sidebarOpen)
    expect(container.getElementsByClassName(styles.overlay)).toHaveLength(0)
  })
})
