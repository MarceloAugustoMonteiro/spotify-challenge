'use client'
import React from 'react'
import LayoutContent from '../components/LayoutContent'
import './globals.css'
import { ReactQueryProvider } from '../providers/react-query'

export default function RootLayout({ children }: { children: React.ReactNode }) {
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
