import { db } from "@/lib/db"
import { getShiftByDate } from "@/lib/finance"
import { money, fmtDate, startOfDayTz, endOfDayTz } from "@/lib/format"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { FlowChart, Donut } from "@/components/dashboard/dashboard-charts"
import { AlertTriangle, TrendingUp, Wallet, Smartphone, Banknote, Receipt, ArrowDownLeft, ShieldCheck, CalendarDays } from "lucide-react"
import Link from "next/link"

export const dynamic = "force-dynamic"

const TYPE_LABELS: Record<string, string> = {
  INCOME: "Ingreso", EXPENSE: "Gasto", WITHDRAWAL: "Retiro personal", TRANSFER_IN: "Transferencia entrante",
  TRANSFER_OUT: "Transferencia saliente", ADJUSTMENT: "Ajuste", OPENING: "Apertura", CLOSING: "Cierre",
  CREDIT_SALE: "Fiado", CREDIT_COLLECTION: "Cobro fiado",
}

function ymd(d: Date) { return fmtDate(d, "yyyy-MM-dd") }

export default async function DiarioPage({ searchParams }: { searchParams: { date?: string } }) {
  const today = new Date()
  const selectedStr = searchParams.date && /^\d{4}-\d{2}-\d{2}$/.test(searchParams.date)
    ? searchParams.date
    : ymd(today)
  const selectedDay = new Date(selectedStr + "T12:00:00")

  const rangeStart = startOfDayTz(new Date(today.getTime() - 60 * 86400000))
  const rangeEnd = endOfDayTz(today)

  const [shifts, movements] = await Promise.all([
    db.shift.findMany({ where: { date: { gte: rangeStart, lte: rangeEnd } }, orderBy: { date: "desc" } }),
    db.movement.findMany({ where: { date: { gte: rangeStart, lte: rangeEnd }, status: "VALID" }, include: { account: true, createdBy: true }, orderBy: [{ date: "desc" }, { createdAt: "asc" }] }),
  ])

  const byDay: Record<string, any> = {}
  for (const m of movements) {
    const k = ymd(m.date)
    byDay[k] ||= { salesCash: 0, salesYape: 0, expenses: 0, withdrawals: 0, expenseCat: {} as Record<string, number>, movements: [] as any[] }
    const amt = Number(m.amount)
    if (m.type === "INCOME") {
      if (m.account.type === "CASH") byDay[k].salesCash += amt
      else if (m.account.type === "YAPE") byDay[k].salesYape += amt
    } else if (m.type === "EXPENSE") {
      byDay[k].expenses += amt
      byDay[k].expenseCat[m.category] = (byDay[k].expenseCat[m.category] || 0) + amt
    } else if (m.type === "WITHDRAWAL") {
      byDay[k].withdrawals += amt
      byDay[k].expenseCat[`Retiro: ${m.category}`] = (byDay[k].expenseCat[`Retiro: ${m.category}`] || 0) + amt
    }
    byDay[k].movements.push(m)
  }

  const dayRows = shifts.map((s) => {
    const k = ymd(s.date)
    const d = byDay[k] || { salesCash: 0, salesYape: 0, expenses: 0, withdrawals: 0 }
    const sales = d.salesCash + d.salesYape
    const net = sales - d.expenses
    const diff = Number(s.cashDifference ?? 0) + Number(s.yapeDifference ?? 0)
    return { shift: s, key: k, salesCash: d.salesCash, salesYape: d.salesYape, sales, expenses: d.expenses, withdrawals: d.withdrawals, net, diff }
  })

  const selectedShift = await getShiftByDate(selectedDay)
  const sel = byDay[selectedStr] || { salesCash: 0, salesYape: 0, expenses: 0, withdrawals: 0, expenseCat: {}, movements: [] }
  const selSales = sel.salesCash + sel.salesYape
  const selNet = selSales - sel.expenses
  const selectedMovements = (sel.movements || []).slice().sort((a: any, b: any) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
  const expenseByCat = Object.entries(sel.expenseCat as Record<string, number>).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
  const flowSeries = [{ date: fmtDate(selectedDay, "dd/MM"), income: selSales, expense: sel.expenses + sel.withdrawals }]

  const diffTotal = selectedShift ? Number(selectedShift.cashDifference ?? 0) + Number(selectedShift.yapeDifference ?? 0) : 0
  const alerts: string[] = []
  if (selectedShift?.status === "OPEN" && selectedStr !== ymd(today)) alerts.push("Esta caja es de un día anterior y sigue abierta.")
  if (selectedShift?.status === "CLOSED" && diffTotal !== 0) alerts.push(`Cierre con diferencia: ${money(diffTotal)}.`)

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F5F5F5]">Resumen por día</h1>
          <p className="text-[#A3A3A3] text-sm">Dashboard diario: ventas, gastos, retiros, apertura, cierre y movimientos.</p>
        </div>
        <form className="flex gap-2 items-center">
          <input type="date" name="date" defaultValue={selectedStr} className="h-10 rounded-md border border-white/10 bg-black/20 px-3 text-sm outline-none focus:border-[#0A84FF]/50" />
          <button className="h-10 px-4 rounded-md bg-[#0A84FF] text-white text-sm font-medium hover:bg-[#ff1ac3]">Ver día</button>
        </form>
      </div>

      <div className="rounded-lg border border-white/10 overflow-x-auto">
        <table className="w-full text-sm min-w-[980px]">
          <thead className="bg-white/[0.035] backdrop-blur-2xl border-b border-white/5 text-left text-[#A3A3A3]">
            <tr>
              <th className="px-3 py-3 font-medium">Fecha</th>
              <th className="px-3 py-3 font-medium">Estado</th>
              <th className="px-3 py-3 font-medium text-right">Apertura</th>
              <th className="px-3 py-3 font-medium text-right">Ventas efec.</th>
              <th className="px-3 py-3 font-medium text-right">Ventas Yape</th>
              <th className="px-3 py-3 font-medium text-right">Total ventas</th>
              <th className="px-3 py-3 font-medium text-right">Gastos</th>
              <th className="px-3 py-3 font-medium text-right">Retiros</th>
              <th className="px-3 py-3 font-medium text-right">Neto</th>
              <th className="px-3 py-3 font-medium text-right">Diferencia</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {dayRows.map((r) => {
              const active = r.key === selectedStr
              return (
                <tr key={r.shift.id} className={`hover:bg-white/[0.02] ${active ? "bg-[#0A84FF]/[0.06]" : ""}`}>
                  <td className="px-3 py-3"><Link href={`/dashboard/diario?date=${r.key}`} className={`font-medium hover:underline ${active ? "text-[#0A84FF]" : "text-[#F5F5F5]"}`}>{fmtDate(r.shift.date, "dd/MM/yyyy")}</Link></td>
                  <td className="px-3 py-3"><span className={`text-xs font-medium ${r.shift.status === "CLOSED" ? "text-emerald-400" : "text-[#0A84FF]"}`}>{r.shift.status === "CLOSED" ? "Cerrado" : "Abierto"}</span></td>
                  <td className="px-3 py-3 text-right text-[#A3A3A3]">{money(Number(r.shift.openingCashBalance))}</td>
                  <td className="px-3 py-3 text-right text-[#F5F5F5]">{money(r.salesCash)}</td>
                  <td className="px-3 py-3 text-right text-[#F5F5F5]">{money(r.salesYape)}</td>
                  <td className="px-3 py-3 text-right text-[#F5F5F5] font-medium">{money(r.sales)}</td>
                  <td className="px-3 py-3 text-right text-red-400/90">{money(r.expenses)}</td>
                  <td className="px-3 py-3 text-right text-amber-400/90">{money(r.withdrawals)}</td>
                  <td className={`px-3 py-3 text-right font-medium ${r.net >= 0 ? "text-emerald-400" : "text-red-400"}`}>{money(r.net)}</td>
                  <td className={`px-3 py-3 text-right font-medium ${r.diff === 0 ? "text-emerald-400" : "text-[#0A84FF]"}`}>{r.shift.status === "CLOSED" ? `${r.diff > 0 ? "+" : ""}${money(r.diff)}` : "—"}</td>
                </tr>
              )
            })}
            {dayRows.length === 0 && <tr><td colSpan={10} className="px-4 py-10 text-center text-[#A3A3A3]">No hay días registrados.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="pt-2 border-t border-white/5">
        <div className="flex items-center gap-2 mb-4">
          <CalendarDays className="h-5 w-5 text-[#0A84FF]" />
          <h2 className="text-lg font-semibold text-[#F5F5F5]">Dashboard del día · {fmtDate(selectedDay, "dd/MM/yyyy")}</h2>
          <span className={`text-xs px-2 py-0.5 rounded-full border ${selectedShift?.status === "OPEN" ? "border-[#0A84FF]/40 text-[#0A84FF]" : selectedShift?.status === "CLOSED" ? "border-emerald-500/40 text-emerald-400" : "border-white/10 text-[#A3A3A3]"}`}>
            {selectedShift?.status === "OPEN" ? "Abierto" : selectedShift?.status === "CLOSED" ? "Cerrado" : "Sin registro"}
          </span>
        </div>

        {alerts.length > 0 && (
          <div className="grid gap-3 md:grid-cols-2 mb-6">
            {alerts.map((a, i) => (
              <div key={i} className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-4 flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400" />
                <p className="text-sm text-[#F5F5F5]">{a}</p>
              </div>
            ))}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Kpi title="Ventas del día" value={money(selSales)} subtitle={`Efec. ${money(sel.salesCash)} · Yape ${money(sel.salesYape)}`} icon={<TrendingUp className="h-5 w-5 text-emerald-400" />} highlight />
          <Kpi title="Gastos operativos" value={money(sel.expenses)} subtitle="Costo del negocio" icon={<Receipt className="h-5 w-5 text-red-400" />} />
          <Kpi title="Retiros personales" value={money(sel.withdrawals)} subtitle="No operativos" icon={<ArrowDownLeft className="h-5 w-5 text-amber-400" />} />
          <Kpi title="Flujo neto" value={money(selNet)} subtitle="Ingresos - gastos operativos" icon={<ShieldCheck className="h-5 w-5 text-emerald-400" />} />
          <Kpi title="Apertura efectivo" value={money(Number(selectedShift?.openingCashBalance ?? 0))} subtitle="Saldo inicial declarado" icon={<Banknote className="h-5 w-5 text-[#F5F5F5]" />} />
          <Kpi title="Apertura Yape" value={money(Number(selectedShift?.openingYapeBalance ?? 0))} subtitle="Saldo inicial Yape" icon={<Smartphone className="h-5 w-5 text-[#F5F5F5]" />} />
          <Kpi title="Esperado efec. / Yape" value={`${money(Number(selectedShift?.expectedCashBalance ?? 0))}`} subtitle={`Yape: ${money(Number(selectedShift?.expectedYapeBalance ?? 0))}`} icon={<Wallet className="h-5 w-5 text-[#0A84FF]" />} />
          <Kpi title="Diferencia cierre" value={selectedShift?.status === "CLOSED" ? money(diffTotal) : "—"} subtitle={selectedShift?.status === "CLOSED" ? "Real - esperado" : "Aún sin cerrar"} icon={<AlertTriangle className={`h-5 w-5 ${diffTotal === 0 ? "text-emerald-400" : "text-[#0A84FF]"}`} />} />
        </div>

        <div className="grid gap-6 xl:grid-cols-3 mt-6">
          <Card className="xl:col-span-2 border-white/10 bg-white/[0.035] backdrop-blur-2xl">
            <CardHeader><CardTitle className="text-[#F5F5F5] text-base">Flujo del día</CardTitle></CardHeader>
            <CardContent><FlowChart data={flowSeries} /></CardContent>
          </Card>
          <Card className="border-white/10 bg-white/[0.035] backdrop-blur-2xl">
            <CardHeader><CardTitle className="text-[#F5F5F5] text-base">Ventas por método</CardTitle></CardHeader>
            <CardContent>
              <Donut data={[{ name: "Efectivo", value: sel.salesCash }, { name: "Yape", value: sel.salesYape }].filter(d => d.value > 0)} />
              <div className="mt-2 space-y-1 text-sm">
                <div className="flex justify-between"><span className="text-[#A3A3A3]">Efectivo</span><span className="text-[#F5F5F5] font-medium">{money(sel.salesCash)}</span></div>
                <div className="flex justify-between"><span className="text-[#A3A3A3]">Yape</span><span className="text-[#F5F5F5] font-medium">{money(sel.salesYape)}</span></div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 xl:grid-cols-2 mt-6">
          <Card className="border-white/10 bg-white/[0.035] backdrop-blur-2xl">
            <CardHeader><CardTitle className="text-[#F5F5F5] text-base">Gastos y retiros por categoría</CardTitle></CardHeader>
            <CardContent>
              {expenseByCat.length ? (
                <>
                  <Donut data={expenseByCat} />
                  <div className="mt-2 space-y-1 text-sm">
                    {expenseByCat.map((c) => (
                      <div key={c.name} className="flex justify-between border-b border-white/5 pb-1"><span className="text-[#A3A3A3] truncate pr-2">{c.name}</span><span className="text-[#F5F5F5] font-medium">{money(c.value)}</span></div>
                    ))}
                  </div>
                </>
              ) : <p className="text-sm text-[#A3A3A3]">Sin gastos ni retiros en este día.</p>}
            </CardContent>
          </Card>

          <Card className="border-white/10 bg-white/[0.035] backdrop-blur-2xl">
            <CardHeader><CardTitle className="text-[#F5F5F5] text-base">Detalle de caja</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <Row label="Estado" value={selectedShift?.status === "OPEN" ? "Abierta" : selectedShift?.status === "CLOSED" ? "Cerrada" : "Sin registro"} />
              <Row label="Apertura efectivo" value={money(Number(selectedShift?.openingCashBalance ?? 0))} />
              <Row label="Apertura Yape" value={money(Number(selectedShift?.openingYapeBalance ?? 0))} />
              <Row label="Esperado efectivo" value={money(Number(selectedShift?.expectedCashBalance ?? 0))} />
              <Row label="Esperado Yape" value={money(Number(selectedShift?.expectedYapeBalance ?? 0))} />
              <Row label="Real efectivo" value={selectedShift?.realCashBalance != null ? money(Number(selectedShift.realCashBalance)) : "—"} />
              <Row label="Real Yape" value={selectedShift?.realYapeBalance != null ? money(Number(selectedShift.realYapeBalance)) : "—"} />
              <Row label="Diferencia efectivo" value={selectedShift?.cashDifference != null ? money(Number(selectedShift.cashDifference)) : "—"} accent={selectedShift?.cashDifference != null ? (Number(selectedShift.cashDifference) === 0 ? "#10B981" : "#0A84FF") : undefined} />
              <Row label="Diferencia Yape" value={selectedShift?.yapeDifference != null ? money(Number(selectedShift.yapeDifference)) : "—"} accent={selectedShift?.yapeDifference != null ? (Number(selectedShift.yapeDifference) === 0 ? "#10B981" : "#0A84FF") : undefined} />
              <div className="text-[#A3A3A3] border-t border-white/5 pt-2 mt-1">Notas: {selectedShift?.notes || "—"}</div>
            </CardContent>
          </Card>
        </div>

        <div className="rounded-lg border border-white/10 overflow-x-auto mt-6">
          <table className="w-full text-sm min-w-[860px]">
            <thead className="bg-white/[0.035] backdrop-blur-2xl border-b border-white/5 text-left text-[#A3A3A3]">
              <tr>
                <th className="px-4 py-3 font-medium">Hora</th>
                <th className="px-4 py-3 font-medium">Tipo</th>
                <th className="px-4 py-3 font-medium">Cuenta</th>
                <th className="px-4 py-3 font-medium">Categoría</th>
                <th className="px-4 py-3 font-medium">Descripción</th>
                <th className="px-4 py-3 font-medium text-right">Monto</th>
                <th className="px-4 py-3 font-medium">Usuario</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {selectedMovements.map((m: any) => {
                const neg = ["EXPENSE", "WITHDRAWAL", "TRANSFER_OUT"].includes(m.type) || Number(m.amount) < 0
                return (
                  <tr key={m.id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3 text-[#F5F5F5]">{m.time}</td>
                    <td className="px-4 py-3 text-[#F5F5F5]">{TYPE_LABELS[m.type] || m.type}</td>
                    <td className="px-4 py-3 text-[#A3A3A3]">{m.account.name}</td>
                    <td className="px-4 py-3 text-[#A3A3A3]">{m.category}</td>
                    <td className="px-4 py-3 text-[#A3A3A3] max-w-[340px] truncate" title={m.description || ""}>{m.description || "—"}</td>
                    <td className={`px-4 py-3 text-right font-medium ${neg ? "text-red-400" : "text-emerald-400"}`}>{neg ? "-" : "+"}{money(Math.abs(Number(m.amount)))}</td>
                    <td className="px-4 py-3 text-[#A3A3A3]">{m.createdBy.name}</td>
                  </tr>
                )
              })}
              {selectedMovements.length === 0 && <tr><td colSpan={7} className="px-4 py-10 text-center text-[#A3A3A3]">No hay movimientos en esta fecha.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

function Kpi({ title, value, subtitle, icon, highlight }: { title: string; value: string; subtitle: string; icon: React.ReactNode; highlight?: boolean }) {
  return (
    <Card className={`border-white/10 bg-white/[0.035] backdrop-blur-2xl ${highlight ? "shadow-[0_0_0_1px_rgba(255,0,184,0.25)]" : ""}`}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-[#A3A3A3]">{title}</p>
            <p className={`text-xl font-bold mt-1 ${highlight ? "text-[#0A84FF]" : "text-[#F5F5F5]"}`}>{value}</p>
            <p className="text-xs text-[#A3A3A3] mt-1 truncate">{subtitle}</p>
          </div>
          <div className="w-9 h-9 rounded-lg bg-white/5 flex items-center justify-center shrink-0">{icon}</div>
        </div>
      </CardContent>
    </Card>
  )
}

function Row({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return <div className="flex justify-between border-b border-white/5 py-2"><span className="text-[#A3A3A3]">{label}</span><span className="font-medium" style={{ color: accent || "#F5F5F5" }}>{value}</span></div>
}
