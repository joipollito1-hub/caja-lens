import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { getSession } from "@/lib/auth"
import { toCsv } from "@/lib/csv"
import { fmtDate } from "@/lib/format"

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 })
  const shifts = await db.shift.findMany({ orderBy: { date: "desc" }, include: { closedBy: true }, take: 1000 })
  const csv = toCsv(shifts.map((s) => ({
    fecha: fmtDate(s.date, "yyyy-MM-dd"),
    estado: s.status,
    apertura_efectivo: Number(s.openingCashBalance).toFixed(2),
    esperado_efectivo: Number(s.expectedCashBalance).toFixed(2),
    real_efectivo: s.realCashBalance == null ? "" : Number(s.realCashBalance).toFixed(2),
    esperado_yape: Number(s.expectedYapeBalance).toFixed(2),
    real_yape: s.realYapeBalance == null ? "" : Number(s.realYapeBalance).toFixed(2),
    diferencia_efectivo: s.cashDifference == null ? "" : Number(s.cashDifference).toFixed(2),
    diferencia_yape: s.yapeDifference == null ? "" : Number(s.yapeDifference).toFixed(2),
    cerro: s.closedBy?.name || "",
  })))
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": "attachment; filename=historial-caja-lens.csv" } })
}
