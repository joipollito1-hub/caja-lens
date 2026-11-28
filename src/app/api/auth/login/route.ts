// src/app/api/auth/login/route.ts
import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { findUserByEmail, comparePassword, signSession } from "@/lib/auth"
import { clearLoginFail, getLoginClientIp, isLoginRateLimited, recordLoginFail } from "@/lib/login-rate-limit"
import { z } from "zod"

const schema = z.object({
  email: z.string().email("Correo inválido"),
  password: z.string().min(1, "Contraseña requerida"),
})

export async function POST(req: Request) {
  const ip = getLoginClientIp(req.headers)
  if (isLoginRateLimited(ip)) {
    return NextResponse.json({ error: "Demasiados intentos. Intenta más tarde." }, { status: 429 })
  }

  const formData = await req.formData()
  const parsed = schema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  })
  if (!parsed.success) {
    recordLoginFail(ip)
    return NextResponse.json({ error: "Credenciales inválidas" }, { status: 401 })
  }
  const { email, password } = parsed.data
  const user = await findUserByEmail(email)
  if (!user || !user.active) { recordLoginFail(ip); return NextResponse.json({ error: "Correo o contraseña incorrectos" }, { status: 401 }) }
  const valid = await comparePassword(password, user.passwordHash)
  if (!valid) { recordLoginFail(ip); return NextResponse.json({ error: "Correo o contraseña incorrectos" }, { status: 401 }) }

  clearLoginFail(ip)
  const token = signSession({ id: user.id, name: user.name, email: user.email, role: user.role as "ADMIN" | "OPERATOR" })
  const store = await cookies()
  store.set("caja_session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  })
  return NextResponse.json({ ok: true })
}