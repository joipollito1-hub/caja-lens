type Attempt = { count: number; resetAt: number }

const attempts = new Map<string, Attempt>()
const WINDOW_MS = 10 * 60 * 1000
const MAX_ATTEMPTS = 10

function prune(now: number) {
  if (attempts.size <= 1000) return
  attempts.forEach((v, k) => {
    if (now > v.resetAt) attempts.delete(k)
  })
}

export function getLoginClientIp(headers: Headers): string {
  const f = headers.get("x-forwarded-for") || ""
  return f.split(",")[0].trim() || "local"
}

export function isLoginRateLimited(ip: string): boolean {
  const now = Date.now()
  const a = attempts.get(ip)
  if (!a || now > a.resetAt) return false
  return a.count >= MAX_ATTEMPTS
}

export function recordLoginFail(ip: string): void {
  const now = Date.now()
  prune(now)
  const a = attempts.get(ip)
  if (!a || now > a.resetAt) attempts.set(ip, { count: 1, resetAt: now + WINDOW_MS })
  else a.count += 1
}

export function clearLoginFail(ip: string): void {
  attempts.delete(ip)
}
