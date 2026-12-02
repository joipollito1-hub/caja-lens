import { db } from "@/lib/db"
import { money, fmtDate } from "@/lib/format"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export const dynamic = "force-dynamic"

export default async function HistorialPage() {
  const shifts = await db.shift.findMany({
    orderBy: { date: "desc" },
    take: 60,
    include: { openedBy: true, closedBy: true },
  })

  const rows = await Promise.all(shifts.map(async (s) => {
    const movements = await db.movement.findMany({ where: { shiftId: s.id, status: "VALID" } })
    let sales = 0, expenses = 0, withdrawals = 0, transfers = 0
    for (const m of movements) {
      const amt = Number(m.amount)
      if (m.type === "INCOME") sales += amt
      if (m.type === "EXPENSE") expenses += amt
      if (m.type === "WITHDRAWAL") withdrawals += amt
      if (m.type === "TRANSFER_IN" || m.type === "TRANSFER_OUT") transfers += amt
    }
    const totalEnd = Number(s.realCashBalance ?? s.expectedCashBalance) + Number(s.realYapeBalance ?? s.expectedYapeBalance)
    const diff = Number(s.cashDifference ?? 0) + Number(s.yapeDifference ?? 0)
    return { s, sales, expenses, withdrawals, transfers, totalEnd, diff }
  }))

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F5F5F5]">Historial</h1>
          <p className="text-[#A3A3A3] text-sm">Cada día con su cierre, diferencias y totales.</p>
        </div>
        <a href="/api/export/historial" className="inline-flex items-center rounded-md border border-white/10 px-3 py-2 text-sm text-[#F5F5F5] hover:bg-white/5">Exportar CSV</a>
      </div>

      <div className="rounded-lg border border-white/10 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-white/[0.035] backdrop-blur-2xl border-b border-white/5 text-left text-[#A3A3A3]">
            <tr>
              <th className="px-4 py-3 font-medium">Fecha</th>
              <th className="px-4 py-3 font-medium">Estado</th>
              <th className="px-4 py-3 font-medium text-right">Ventas</th>
              <th className="px-4 py-3 font-medium text-right">Gastos</th>
              <th className="px-4 py-3 font-medium text-right">Retiros</th>
              <th className="px-4 py-3 font-medium text-right">Total final</th>
              <th className="px-4 py-3 font-medium text-right">Diferencia</th>
              <th className="px-4 py-3 font-medium">Cerró</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {rows.map(({ s, sales, expenses, withdrawals, totalEnd, diff }) => (
              <tr key={s.id} className="hover:bg-white/[0.02]">
                <td className="px-4 py-3 text-[#F5F5F5] whitespace-nowrap">{fmtDate(s.date, "dd/MM/yyyy")}</td>
                <td className="px-4 py-3"><span className={`text-xs font-medium ${s.status === "CLOSED" ? "text-emerald-400" : "text-[#0A84FF]"}`}>{s.status === "CLOSED" ? "Cerrado" : "Abierto"}</span></td>
                <td className="px-4 py-3 text-right text-[#F5F5F5]">{money(sales)}</td>
                <td className="px-4 py-3 text-right text-[#A3A3A3]">{money(expenses)}</td>
                <td className="px-4 py-3 text-right text-[#A3A3A3]">{money(withdrawals)}</td>
                <td className="px-4 py-3 text-right text-[#F5F5F5] font-medium">{money(totalEnd)}</td>
                <td className={`px-4 py-3 text-right font-medium ${diff === 0 ? "text-emerald-400" : "text-[#0A84FF]"}`}>{diff > 0 ? "+" : ""}{money(diff)}</td>
                <td className="px-4 py-3 text-[#A3A3A3]">{s.closedBy?.name || "—"}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={8} className="px-4 py-10 text-center text-[#A3A3A3]">Aún no hay cierres registrados.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
