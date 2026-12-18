import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import LayoutContent from '../components/LayoutContent'
import './globals.css'
import { ReactQueryProvider } from '../providers/react-query'

export const metadata: Metadata = {
  title: 'Spotify Challenge | Seu diário musical',
  description:
    'Seu histórico musical, artistas favoritos e playlists em um só lugar. Conecte sua conta Spotify e acompanhe o que você está ouvindo.'
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <ReactQueryProvider>
          <LayoutContent>{children}</LayoutContent>
        </ReactQueryProvider>
      </body>
    </html>
  )
}
