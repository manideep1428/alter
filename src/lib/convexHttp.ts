const siteUrlFromEnv = import.meta.env.VITE_CONVEX_SITE_URL as string | undefined
const cloudUrlFromEnv = import.meta.env.VITE_CONVEX_URL as string | undefined

export function getConvexSiteUrl(): string | null {
  if (siteUrlFromEnv && siteUrlFromEnv.trim()) {
    return siteUrlFromEnv.trim().replace(/\/+$/, '')
  }
  if (cloudUrlFromEnv && cloudUrlFromEnv.includes('.convex.cloud')) {
    return cloudUrlFromEnv
      .trim()
      .replace('.convex.cloud', '.convex.site')
      .replace(/\/+$/, '')
  }
  return null
}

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

export async function postConvexApi<TResponse>(
  path: string,
  payload: Record<string, unknown>,
): Promise<TResponse> {
  const baseUrl = getConvexSiteUrl()
  if (!baseUrl) {
    throw new Error('Waitlist service URL is not configured.')
  }

  if (!checkClientBurstLimit()) {
    throw new Error('Too many clicks too quickly. Please wait a second.')
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })

  const data = (await response.json().catch(() => ({}))) as Record<
    string,
    unknown
  >

  if (!response.ok) {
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
