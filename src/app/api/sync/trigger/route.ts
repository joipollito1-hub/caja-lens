import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { syncAll, isOnline } from "@/lib/sync"

export const dynamic = "force-dynamic"

export async function POST() {
  const user = await getSession()
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 })

  const online = await isOnline()
  if (!online) return NextResponse.json({ ok: false, online: false, reason: "Sin conexión" })

  const result = await syncAll()
  return NextResponse.json({ ok: true, online: true, ...result })
}