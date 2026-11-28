import { NextResponse } from "next/server"
import { cookies } from "next/headers"

function clearSession(res: NextResponse) {
  res.cookies.set("caja_session", "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  })
  return res
}

export async function POST(req: Request) {
  const url = new URL(req.url)
  const to = url.searchParams.get("to") === "web" ? "/web/login" : null
  const accept = req.headers.get("accept") || ""
  if (to || accept.includes("application/json")) {
    return clearSession(NextResponse.json({ ok: true }))
  }
  return clearSession(NextResponse.json({ ok: true }))
}

export async function GET(req: Request) {
  const url = new URL(req.url)
  const to = url.searchParams.get("to") === "web" ? "/web/login" : "/login"
  return clearSession(NextResponse.redirect(new URL(to, req.url)))
}
