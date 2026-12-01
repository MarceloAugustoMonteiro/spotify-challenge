import axios from 'axios'

export function logError(operation: string, code: string, error: unknown): void {
  const status = axios.isAxiosError(error) ? error.response?.status : undefined

  console.error({ operation, code, ...(typeof status === 'number' ? { status } : {}) })
}
