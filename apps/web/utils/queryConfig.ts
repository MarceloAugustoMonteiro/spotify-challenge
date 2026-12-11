export const RESOURCE_CACHE = {
  staleTime: 5 * 60 * 1000,
  gcTime: 10 * 60 * 1000
} as const

export const SESSION_CACHE = {
  staleTime: 30_000
} as const

export const SESSION_RECHECK_INTERVAL_MS = 60_000

export const PROFILE_CACHE = {
  staleTime: Infinity,
  gcTime: Infinity
} as const
