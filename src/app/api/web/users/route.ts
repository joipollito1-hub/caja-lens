import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { db } from "@/lib/db"
import { getSession } from "@/lib/auth"

export const dynamic = "force-dynamic"

async function requireAdmin() {
  const user = await getSession()
  if (!user) return { error: NextResponse.json({ error: "No autenticado" }, { status: 401 }) as any }
  if (user.role !== "ADMIN") return { error: NextResponse.json({ error: "Solo administradores" }, { status: 403 }) as any }
  return { user }
}

export async function GET() {
  const auth = await requireAdmin()
  if ("error" in auth) return auth.error
  const users = await db.user.findMany({
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, email: true, role: true, active: true, createdAt: true },
  })
  return NextResponse.json({ users })
}

export async function POST(req: Request) {
  const auth = await requireAdmin()
  if ("error" in auth) return auth.error
  let body: any
  try { body = await req.json() } catch { return NextResponse.json({ error: "JSON inválido" }, { status: 400 }) }

  const name = String(body?.name || "").trim()
  const email = String(body?.email || "").trim().toLowerCase()
  const password = String(body?.password || "")
  const role = String(body?.role || "OPERATOR")
  if (!name || !email || password.length < 8) return NextResponse.json({ error: "Nombre, correo y contraseña (mín. 8) son obligatorios." }, { status: 400 })
  if (!["ADMIN", "OPERATOR"].includes(role)) return NextResponse.json({ error: "Rol inválido." }, { status: 400 })

  const exists = await db.user.findUnique({ where: { email } })
  if (exists) return NextResponse.json({ error: "Ya existe un usuario con ese correo." }, { status: 409 })

  const passwordHash = await bcrypt.hash(password, 10)
  const user = await db.user.create({ data: { name, email, passwordHash, role }, select: { id: true, name: true, email: true, role: true, active: true } })
  return NextResponse.json({ ok: true, user })
}

export async function DELETE(req: Request) {
  const auth = await requireAdmin()
  if ("error" in auth) return auth.error
  const url = new URL(req.url)
  const id = url.searchParams.get("id") || ""
  if (!id) return NextResponse.json({ error: "ID requerido" }, { status: 400 })
  if (id === auth.user.id) return NextResponse.json({ error: "No puedes eliminar tu propio usuario." }, { status: 400 })

  const target = await db.user.findUnique({ where: { id }, select: { id: true, role: true } })
  if (!target) return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 })

  if (target.role === "ADMIN") {
    const admins = await db.user.count({ where: { role: "ADMIN", active: true } })
    if (admins <= 1) return NextResponse.json({ error: "No puedes eliminar el último administrador." }, { status: 400 })
  }

  try {
    await db.user.delete({ where: { id } })
    return NextResponse.json({ ok: true, deactivated: false })
  } catch (err: any) {
    if (err?.code === "P2003" || String(err?.message || "").includes("Foreign key")) {
      await db.user.update({ where: { id }, data: { active: false } })
      return NextResponse.json({ ok: true, deactivated: true })
    }
    throw err
  }
}