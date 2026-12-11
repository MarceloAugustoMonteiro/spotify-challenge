const API = process.env.NEXT_PUBLIC_API_BASE_URL!

export class AuthError extends Error {
  constructor(
    public status: number,
    public retryAt: number,
    message: string,
    public code?: string
  ) {
    super(message)
  }
}

async function request<T>(path: string, method: 'GET', signal: AbortSignal): Promise<T>
async function request(path: string, method: 'DELETE', signal: AbortSignal): Promise<void>
async function request<T>(
  path: string,
  method: 'GET' | 'DELETE',
  signal: AbortSignal
): Promise<T | void> {
  const controller = new AbortController()
  const abort = () => controller.abort()

  signal.addEventListener('abort', abort, { once: true })

  if (signal.aborted) {
    controller.abort()
  }

  const timer = setTimeout(abort, 12_000)

  try {
    const response = await fetch(`${API}${path}`, {
      method,
      credentials: 'include',
      cache: 'no-store',
      signal: controller.signal
    })

    if (response.ok) {
      return method === 'DELETE' ? undefined : await response.json()
    }

    const body = await response.json().catch(() => ({}))
    const raw = response.headers?.get('Retry-After')
    const until = raw && /^\d+$/.test(raw) ? Date.now() + Number(raw) * 1000 : Date.parse(raw ?? '')
    const message =
      response.status === 403
        ? body.error === 'spotify_owner_premium_required'
          ? 'O acesso ao Spotify está indisponível porque o responsável por este aplicativo não possui uma assinatura Spotify Premium ativa. A assinatura precisa estar ativa na conta do responsável; o Premium dos visitantes não libera o acesso. Se a assinatura foi ativada recentemente, a liberação pode levar algumas horas.'
          : body.error === 'spotify_history_permission_required'
            ? 'Para exibir seu diário musical, entre novamente com o Spotify e autorize o acesso às reproduções recentes.'
            : 'O Spotify não autorizou o acesso deste aplicativo à sua conta. Verifique as permissões e os usuários autorizados do aplicativo.'
        : response.status === 429
          ? 'O limite de consultas ao Spotify foi atingido. Aguarde antes de tentar novamente.'
          : method === 'DELETE'
            ? 'Não foi possível confirmar a remoção. Verifique sua biblioteca no Spotify antes de tentar novamente.'
            : path === '/auth/session' || path === '/api/me'
              ? 'Não foi possível verificar sua sessão agora. Verifique sua conexão e tente novamente.'
              : 'Não foi possível carregar os dados. Verifique sua conexão e tente novamente.'

    throw new AuthError(
      response.status,
      response.status === 429 ? (Number.isFinite(until) ? until : Date.now() + 30_000) : 0,
      message,
      typeof body.error === 'string' ? body.error : undefined
    )
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', abort)
  }
}

export function read<T>(
  path: string,
  signal: AbortSignal = new AbortController().signal
): Promise<T> {
  return request<T>(path, 'GET', signal)
}

export function remove(path: string): Promise<void> {
  return request(path, 'DELETE', new AbortController().signal)
}
