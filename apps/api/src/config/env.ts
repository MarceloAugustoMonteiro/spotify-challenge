import { z } from 'zod'

const httpUrl = z.url().refine((value) => /^https?:\/\//.test(value))

const schema = z.object({
  SPOTIFY_CLIENT_ID: z.string().trim().min(1),
  SPOTIFY_CLIENT_SECRET: z.string().trim().min(1),
  SPOTIFY_REDIRECT_URI: httpUrl,
  JWT_SECRET: z.string().min(1),
  COOKIE_NAME: z
    .string()
    .regex(/^[a-zA-Z0-9_-]+$/)
    .default('sp_session'),
  CORS_ORIGIN: httpUrl
    .refine((value) => {
      try {
        return new URL(value).origin === value
      } catch {
        return false
      }
    })
    .default('http://127.0.0.1:3000'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001)
})

export function parseEnv(input: NodeJS.ProcessEnv) {
  const result = schema.safeParse(input)

  if (!result.success) {
    const fields = [...new Set(result.error.issues.map((issue) => issue.path.join('.')))]

    throw new Error(`Invalid environment variables: ${fields.join(', ')}`)
  }

  if (input.NODE_ENV === 'production' && result.data.JWT_SECRET.length < 32) {
    throw new Error(
      'Invalid environment variables: JWT_SECRET (minimum 32 characters in production)'
    )
  }

  return result.data
}

export const env = parseEnv(process.env)
