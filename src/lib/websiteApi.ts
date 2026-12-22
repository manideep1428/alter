// Public forms go directly to the Worker so rate limits see the visitor's IP.
const baseUrl = import.meta.env.DEV ? '' : 'https://myalter-backend.myalter-cloud.workers.dev'

// Client-side burst guard: caps rapid UI calls to <= 10 requests per second
const recentTimestamps: number[] = []

function checkClientBurstLimit(): boolean {
  const now = Date.now()
  while (recentTimestamps.length > 0 && now - recentTimestamps[0] > 1000) {
    recentTimestamps.shift()
  }
  if (recentTimestamps.length >= 10) {
    return false
  }
  recentTimestamps.push(now)
  return true
}

export async function postWebsiteApi<TResponse>(
  path: string,
  payload: Record<string, unknown>,
): Promise<TResponse> {
  if (!checkClientBurstLimit()) {
    throw new Error('Too many clicks too quickly. Please wait a second.')
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })

  const data = (await response.json().catch(() => ({}))) as Record<
    string,
    unknown
  >

  if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) {
    const message =
      typeof data.error === 'string'
        ? data.error
        : response.status === 429
          ? 'Too many requests. Please wait a moment and try again.'
          : 'Request failed. Please try again.'
    throw new Error(message)
  }

  return data as TResponse
}
