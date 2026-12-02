import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render as renderUI, renderHook as renderHookUI } from '@testing-library/react'

export function createWrapper(
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
}

export function render(ui: React.ReactNode) {
  return renderUI(ui, { wrapper: createWrapper() })
}

export function renderHook<T>(callback: () => T) {
  return renderHookUI(callback, { wrapper: createWrapper() })
}
