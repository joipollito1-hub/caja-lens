import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { getSession } from "@/lib/auth"
import { toCsv } from "@/lib/csv"
import { fmtDate } from "@/lib/format"

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 })
  const movements = await db.movement.findMany({ include: { account: true, createdBy: true }, orderBy: [{ date: "desc" }, { createdAt: "desc" }], take: 5000 })
  const csv = toCsv(movements.map((m) => ({
    fecha: fmtDate(m.date, "yyyy-MM-dd"),
    hora: m.time,
    tipo: m.type,
    cuenta: m.account.name,
    metodo: m.method,
    categoria: m.category,
    monto: Number(m.amount).toFixed(2),
    descripcion: m.description || "",
    estado: m.status,
    usuario: m.createdBy.name,
  })))
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": "attachment; filename=movimientos-caja-lens.csv" } })
}
