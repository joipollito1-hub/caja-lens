"use server"

import { cookies, headers } from "next/headers"
import { redirect } from "next/navigation"
import { findUserByEmail, comparePassword, signSession } from "@/lib/auth"
import { clearLoginFail, getLoginClientIp, isLoginRateLimited, recordLoginFail } from "@/lib/login-rate-limit"
import { z } from "zod"

const schema = z.object({
  email: z.string().email("Correo inválido"),
  password: z.string().min(1, "Contraseña requerida"),
})

export async function loginAction(
  prevState: { error?: string } | null,
  formData: FormData
): Promise<{ error?: string } | null> {
  const h = await headers()
  const ip = getLoginClientIp(h)
  if (isLoginRateLimited(ip)) {
    return { error: "Demasiados intentos. Intenta más tarde." }
  }

  const parsed = schema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  })

  if (!parsed.success) {
    recordLoginFail(ip)
    return { error: parsed.error.flatten().fieldErrors.email?.[0] || parsed.error.flatten().fieldErrors.password?.[0] || "Credenciales inválidas" }
  }

  const { email, password } = parsed.data

  const user = await findUserByEmail(email)
  if (!user || !user.active) {
    recordLoginFail(ip)
    return { error: "Correo o contraseña incorrectos" }
  }

  const valid = await comparePassword(password, user.passwordHash)
  if (!valid) {
    recordLoginFail(ip)
    return { error: "Correo o contraseña incorrectos" }
  }

  clearLoginFail(ip)
  const token = signSession({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role as "ADMIN" | "OPERATOR",
  })

  const store = await cookies()
  store.set("caja_session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  })

  redirect("/dashboard")
}
