import type { Metadata } from 'next'
import { DM_Sans, Rubik } from 'next/font/google'
import type { ReactNode } from 'react'
import LayoutContent from '../components/LayoutContent'
import './globals.css'
import { ReactQueryProvider } from '../providers/react-query'

const dmSans = DM_Sans({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-dm-sans'
})

const rubik = Rubik({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-rubik'
})

export const metadata: Metadata = {
  title: 'Spotify Challenge | Seu diário musical',
  description:
    'Seu histórico musical, artistas favoritos e playlists em um só lugar. Conecte sua conta Spotify e acompanhe o que você está ouvindo.'
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="pt-BR"
      className={`${dmSans.variable} ${rubik.variable}`}
    >
      <body>
        <ReactQueryProvider>
          <LayoutContent>{children}</LayoutContent>
        </ReactQueryProvider>
      </body>
    </html>
  )
}
