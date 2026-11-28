import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { db } from "@/lib/db"

export async function PATCH(req: Request) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 })

  const body = await req.json().catch(() => null) as { avatarUrl?: string | null } | null
  if (!body || !("avatarUrl" in body)) {
    return NextResponse.json({ error: "avatarUrl requerido" }, { status: 400 })
  }

  const avatarUrl = body.avatarUrl
  if (avatarUrl !== null) {
    if (
      typeof avatarUrl !== "string" ||
      !/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(avatarUrl)
    ) {
      return NextResponse.json({ error: "Imagen inválida (solo PNG, JPG, WEBP o GIF)" }, { status: 400 })
    }
    if (avatarUrl.length > 2_000_000) {
      return NextResponse.json({ error: "Imagen demasiado grande" }, { status: 400 })
    }
  }

  const user = await db.user.update({
    where: { id: session.id },
    data: { avatarUrl },
    select: { id: true, name: true, email: true, role: true, avatarUrl: true },
  })

  return NextResponse.json({ user })
}
