import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

function withSecurityHeaders(res: NextResponse) {
  res.headers.set("X-Content-Type-Options", "nosniff")
  res.headers.set("X-Frame-Options", "DENY")
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin")
  res.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
  res.headers.set("X-XSS-Protection", "0")
  res.headers.set("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self' https:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'")
  if (process.env.NODE_ENV === "production") {
    res.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
  }
  return res
}

function base64UrlToUint8Array(b64url: string): Uint8Array {
  const b64 = b64url.replace(/-/g, "+").replace(/_/g, "/")
  const pad = b64.length % 4 === 0 ? "" : "=".repeat(4 - (b64.length % 4))
  const bin = atob(b64 + pad)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes
}

async function hasValidSessionCookie(token: string | undefined): Promise<boolean> {
  if (!token) return false
  const secret =
    process.env.JWT_SECRET ||
    (process.env.NODE_ENV !== "production" ? "caja-lens-dev-secret-local-only" : "")
  if (!secret) return false
  const parts = token.split(".")
  if (parts.length !== 3) return false
  try {
    const [headerB64, payloadB64, sigB64] = parts
    const header = JSON.parse(new TextDecoder().decode(base64UrlToUint8Array(headerB64)))
    if (header?.alg !== "HS256") return false
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    )
    const sigBytes = base64UrlToUint8Array(sigB64)
    const dataBytes = new TextEncoder().encode(`${headerB64}.${payloadB64}`)
    const ok = await crypto.subtle.verify("HMAC", key, sigBytes as BufferSource, dataBytes as BufferSource)
    if (!ok) return false
    const payload = JSON.parse(new TextDecoder().decode(base64UrlToUint8Array(payloadB64)))
    if (typeof payload?.exp === "number" && payload.exp * 1000 < Date.now()) return false
    return Boolean(payload?.id && payload?.role)
  } catch {
    return false
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const rawCookie = request.cookies.get("caja_session")?.value

  if (pathname.startsWith("/api/auth")) return withSecurityHeaders(NextResponse.next())
  if (pathname.startsWith("/api/")) return withSecurityHeaders(NextResponse.next())
  if (pathname.startsWith("/updates/")) return withSecurityHeaders(NextResponse.next())
  if (/\.(?:png|jpg|jpeg|gif|webp|svg|ico|css|js|txt|woff2?|ttf|map)$/i.test(pathname)) return withSecurityHeaders(NextResponse.next())

  const sessionValid = await hasValidSessionCookie(rawCookie)

  // Root -> monitor web
  if (pathname === "/") return withSecurityHeaders(NextResponse.redirect(new URL("/web", request.url)))

  // Web monitor login
  if (pathname === "/web/login") {
    if (sessionValid) return withSecurityHeaders(NextResponse.redirect(new URL("/web", request.url)))
    return withSecurityHeaders(NextResponse.next())
  }

  // Web monitor (read-only) - redirect to its own login if no valid session
  if (pathname.startsWith("/web")) {
    if (!sessionValid) {
      const res = NextResponse.redirect(new URL("/web/login", request.url))
      if (rawCookie) res.cookies.delete("caja_session")
      return withSecurityHeaders(res)
    }
    return withSecurityHeaders(NextResponse.next())
  }

  // Si WEB_MONITOR_ONLY=true (servidor web en Fly.io), bloquear/redirigir el panel de escritorio
  if (process.env.WEB_MONITOR_ONLY === "true") {
    const dest = sessionValid ? "/web" : "/web/login"
    return withSecurityHeaders(NextResponse.redirect(new URL(dest, request.url)))
  }

  // Desktop app routes
  if (pathname === "/login") {
    if (sessionValid) return withSecurityHeaders(NextResponse.redirect(new URL("/dashboard", request.url)))
    return withSecurityHeaders(NextResponse.next())
  }

  if (!sessionValid) {
    const res = NextResponse.redirect(new URL("/login", request.url))
    if (rawCookie) res.cookies.delete("caja_session")
    return withSecurityHeaders(res)
  }
  return withSecurityHeaders(NextResponse.next())
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
}