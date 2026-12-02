import { db } from "@/lib/db"
import { getAccountBalances, calcNetFlow, getShiftByDate, getCurrentOpenShift, getLatestShift } from "@/lib/finance"
import { money, fmtDate, fmtDateTime, startOfDayTz, endOfDayTz } from "@/lib/format"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { FlowChart, Donut } from "@/components/dashboard/dashboard-charts"
import { AlertTriangle } from "lucide-react"
import Link from "next/link"

export const dynamic = "force-dynamic"

export default async function DashboardPage({ searchParams }: { searchParams?: { period?: string } }) {
  const period = ["day", "month", "year"].includes(searchParams?.period || "") ? (searchParams!.period as "day" | "month" | "year") : "day"
  const now = new Date()
  const start = startOfDayTz(now)
  const end = endOfDayTz(now)
  const ymd = fmtDate(start, "yyyy-MM-dd")
  const [yearStr, monthStr] = ymd.split("-")
  const monthNum = Number(monthStr)
  const yearNum = Number(yearStr)
  const prevMonthYear = monthNum === 1 ? yearNum - 1 : yearNum
  const prevMonthNum = monthNum === 1 ? 12 : monthNum - 1
  const monthStart = startOfDayTz(new Date(`${yearStr}-${monthStr}-01T12:00:00`))
  const prevMonthStart = startOfDayTz(new Date(`${prevMonthYear}-${String(prevMonthNum).padStart(2, "0")}-01T12:00:00`))
  const yearStart = startOfDayTz(new Date(`${yearStr}-01-01T12:00:00`))
  const queryStart = prevMonthStart < yearStart ? prevMonthStart : yearStart

  const [accounts, todayMovements, rangeMovements, todayShift, openShift, latestShift, weekMovements, lastClosedShift] = await Promise.all([
    getAccountBalances(),
    db.movement.findMany({ where: { date: { gte: start, lte: end }, status: "VALID" }, include: { account: true } }),
    db.movement.findMany({ where: { date: { gte: queryStart, lte: end }, status: "VALID" }, include: { account: true } }),
    getShiftByDate(now),
    getCurrentOpenShift(),
    getLatestShift(),
    db.movement.findMany({ where: { date: { gte: startOfDayTz(new Date(now.getTime() - 6 * 86400000)), lte: end }, status: "VALID" } }),
    db.shift.findFirst({ where: { status: "CLOSED" }, orderBy: { date: "desc" } }),
  ])
  const shift = todayShift || openShift || latestShift

  const monthMovements = rangeMovements.filter((m) => m.date >= monthStart)
  const prevMonthMovements = rangeMovements.filter((m) => m.date >= prevMonthStart && m.date < monthStart)
  const yearMovements = rangeMovements.filter((m) => m.date >= yearStart)
  const periodMovements = period === "year" ? yearMovements : period === "month" ? monthMovements : todayMovements
  const periodLabel = period === "year" ? "este año" : period === "month" ? "este mes" : "hoy"
  const periodSalesLabel = period === "year" ? "Ventas · año" : period === "month" ? "Ventas · mes" : "Ventas hoy"

  const dayFlow = calcNetFlow(todayMovements)
  const monthFlow = calcNetFlow(monthMovements)
  const prevMonthFlow = calcNetFlow(prevMonthMovements)
  const yearFlow = calcNetFlow(yearMovements)
  const flow = period === "year" ? yearFlow : period === "month" ? monthFlow : dayFlow
  const cashIncome = periodMovements.filter((m) => m.type === "INCOME" && m.account.type === "CASH").reduce((s, m) => s + Number(m.amount), 0)
  const yapeIncome = periodMovements.filter((m) => m.type === "INCOME" && m.account.type === "YAPE").reduce((s, m) => s + Number(m.amount), 0)

  const monthExpenseRatio = monthFlow.income > 0 ? Math.round((monthFlow.expense / monthFlow.income) * 100) : 0
  const monthExpenseDelta = prevMonthFlow.expense > 0
    ? Math.round(((monthFlow.expense - prevMonthFlow.expense) / prevMonthFlow.expense) * 100)
    : null
  const lastDiff = (Number(lastClosedShift?.cashDifference ?? 0) + Number(lastClosedShift?.yapeDifference ?? 0))
  const receivable = Number((shift as any)?.expectedReceivableBalance ?? (shift as any)?.openingReceivableBalance ?? 0)
  const totalReferencia = accounts.total + receivable

  const days: Record<string, { income: number; expense: number }> = {}
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000)
    days[fmtDate(d, "dd/MM")] = { income: 0, expense: 0 }
  }
  for (const m of weekMovements) {
    const k = fmtDate(m.date, "dd/MM")
    if (!days[k]) continue
    const amt = Number(m.amount)
    if (m.type === "INCOME") days[k].income += amt
    if (m.type === "EXPENSE" || m.type === "WITHDRAWAL") days[k].expense += amt
  }
  const weekData = Object.entries(days).map(([date, v]) => ({ date, ...v }))

  const catMap: Record<string, number> = {}
  for (const m of periodMovements.filter((m) => m.type === "EXPENSE" || m.type === "WITHDRAWAL")) {
    catMap[m.category] = (catMap[m.category] || 0) + Number(m.amount)
  }
  const expenseByCat = Object.entries(catMap).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)

  const minCash = Number((await db.config.findUnique({ where: { key: "min_cash_limit" } }))?.value ?? 0)
  const alerts: { tone: "magenta" | "amber"; text: string }[] = []
  if (lastDiff !== 0) alerts.push({ tone: "magenta", text: `Último cierre con diferencia: ${money(lastDiff)}.` })
  if (minCash > 0 && accounts.cash < minCash) alerts.push({ tone: "amber", text: `Efectivo bajo el mínimo configurado (${money(minCash)}).` })
  if (shift?.status === "OPEN" && fmtDate(shift.date, "yyyy-MM-dd") !== fmtDate(now, "yyyy-MM-dd")) alerts.push({ tone: "amber", text: "Hay una caja abierta de un día anterior." })

  let health = 100
  if (lastDiff !== 0) health -= 20
  if (!shift) health -= 15
  if (shift?.status === "OPEN" && fmtDate(shift.date, "yyyy-MM-dd") !== fmtDate(now, "yyyy-MM-dd")) health -= 20
  if (minCash > 0 && accounts.cash < minCash) health -= 15
  if (accounts.cash < 0 || accounts.yape < 0) health -= 20
  if (todayMovements.length === 0) health -= 10
  health = Math.max(0, Math.min(100, health))

  return (
    <div className="space-y-8 max-w-[1600px]">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-[#737373] mb-2">Resumen</p>
          <h1 className="text-[28px] leading-none font-semibold tracking-[-0.03em] text-[#F5F5F5]">Dashboard</h1>
        </div>
        <div className="text-[13px] text-[#737373]">
          {fmtDate(now, "dd/MM/yyyy")} · <span className={shift?.status === "OPEN" ? "text-[#FF00B8]" : shift?.status === "CLOSED" ? "text-emerald-400" : "text-[#A3A3A3]"}>Caja {shift?.status === "OPEN" ? "abierta" : shift?.status === "CLOSED" ? "cerrada" : "sin abrir"}</span>
        </div>
      </div>

      {alerts.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2">
          {alerts.map((a, i) => (
            <div key={i} className={`rounded-xl border px-4 py-3 flex items-start gap-3 ${a.tone === "magenta" ? "border-[#FF00B8]/20 bg-[#FF00B8]/[0.04]" : "border-amber-500/20 bg-amber-500/[0.04]"}`}>
              <AlertTriangle className={`h-4 w-4 mt-0.5 shrink-0 ${a.tone === "magenta" ? "text-[#FF00B8]" : "text-amber-400"}`} />
              <p className="text-[13px] text-[#D4D4D4]">{a.text}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-px bg-white/[0.06] rounded-xl overflow-hidden border border-white/[0.06] sm:grid-cols-2 xl:grid-cols-5">
        <Metric label="Disponible real" value={money(accounts.total)} note="Efectivo + Yape" accent="#FF00B8" />
        <Metric label="Efectivo" value={money(accounts.cash)} note="Caja" />
        <Metric label="Yape" value={money(accounts.yape)} note="Billetera" />
        <Metric label="Por cobrar" value={money(receivable)} note="Fiado pendiente" accent="#F59E0B" />
        <Metric label="Total ref. POS" value={money(totalReferencia)} note="Disponible + por cobrar" />
        <Metric label={periodSalesLabel} value={money(flow.income)} note={`Efec. ${money(cashIncome)} · Yape ${money(yapeIncome)}`} accent="#10B981" />
        <Metric label="Gastos de tienda" value={money(flow.expense)} note={`Solo negocio · ${periodLabel}`} />
        <Metric label="Retiros personales" value={money(flow.withdrawals)} note={`Uso personal · ${periodLabel}`} />
        <Metric label="Flujo neto" value={money(flow.net)} note="Ingresos - gastos" accent={flow.net >= 0 ? "#10B981" : "#FF00B8"} />
        <Metric label="Dif. último cierre" value={money(lastDiff)} note={lastClosedShift ? fmtDate(lastClosedShift.date, "dd/MM/yyyy") : "Sin cierres"} accent={lastDiff === 0 ? "#10B981" : "#FF00B8"} />
      </div>

      <Card className="bg-[#0B0B0B]">
        <CardHeader className="pb-3 flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-[13px] font-medium text-[#A3A3A3]">Gastos de la Tienda · Hoy / Este mes / Este año</CardTitle>
            <p className="text-[11px] text-[#737373] mt-0.5">Gastos operativos del negocio (luz, internet, compras) separados de tus retiros personales</p>
          </div>
          <div className="flex items-center gap-3 text-[11px]">
            <Link href="/dashboard/billetera" className="font-medium text-[#0A84FF] hover:underline whitespace-nowrap">
              Mi Billetera →
            </Link>
            <Link href="/dashboard/estadisticas" className="font-medium text-[#A1A1AA] hover:text-white whitespace-nowrap">
              Estadísticas →
            </Link>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 md:grid-cols-3">
            {[
              { title: "Hoy", sub: fmtDate(start, "dd/MM/yyyy"), f: dayFlow, active: period === "day", extra: dayFlow.income > 0 && (dayFlow.expense + dayFlow.withdrawals) > dayFlow.income ? "Salidas superan ventas hoy" : null },
              { title: "Este mes", sub: fmtDate(start, "MM/yyyy"), f: monthFlow, active: period === "month", extra: `${monthExpenseRatio}% de ventas${monthExpenseDelta !== null ? ` · ${monthExpenseDelta > 0 ? `+${monthExpenseDelta}%` : `${monthExpenseDelta}%`} vs. mes ant.` : ""}` },
              { title: "Este año", sub: yearStr, f: yearFlow, active: period === "year", extra: yearFlow.income > 0 ? `${Math.round((yearFlow.expense / yearFlow.income) * 100)}% de ventas del año` : null },
            ].map((item) => {
              const totalSalido = item.f.expense + item.f.withdrawals
              return (
                <div
                  key={item.title}
                  className={`rounded-2xl border p-4 transition-colors ${
                    item.active ? "border-[#0A84FF]/40 bg-[#0A84FF]/[0.06]" : "border-white/[0.07] bg-white/[0.02]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-medium text-[#E5E5E5]">{item.title}</span>
                    <span className="text-[11px] text-[#737373] tabular-nums">{item.sub}</span>
                  </div>
                  <div className="mt-2 flex items-baseline justify-between gap-2">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[#737373] block">Gasto de tienda</span>
                      <span className="text-2xl font-semibold tracking-tight text-white tabular-nums">{money(item.f.expense)}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] uppercase tracking-wider text-[#737373] block">Total salido</span>
                      <span className="text-sm font-medium text-[#A3A3A3] tabular-nums">{money(totalSalido)}</span>
                    </div>
                  </div>
                  {item.extra && <p className="mt-1.5 text-[11px] text-[#A3A3A3]">{item.extra}</p>}
                  <div className="mt-3 pt-2.5 border-t border-white/[0.06] grid grid-cols-2 gap-2 text-[11px]">
                    <div>
                      <span className="text-[#737373] block">Retiros personales</span>
                      <span className="text-[#F59E0B] font-medium tabular-nums">{money(item.f.withdrawals)}</span>
                    </div>
                    <div>
                      <span className="text-[#737373] block">Ganancia negocio</span>
                      <span className={`font-medium tabular-nums ${item.f.net >= 0 ? "text-[#10B981]" : "text-[#FF00B8]"}`}>{money(item.f.net)}</span>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
          <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <span className="text-[#A3A3A3]">
              Fórmula ({periodLabel}): <strong className="text-white tabular-nums">{money(flow.income)}</strong> ventas − <strong className="text-white tabular-nums">{money(flow.expense)}</strong> tienda = <strong className={flow.net >= 0 ? "text-[#10B981] tabular-nums" : "text-[#FF00B8] tabular-nums"}>{money(flow.net)}</strong> ganancia negocio
            </span>
            <span className="text-[#737373] tabular-nums">
              Tras retiros ({money(flow.withdrawals)}): <strong className="text-[#E5E5E5]">{money(flow.net - flow.withdrawals)}</strong>
            </span>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2 bg-[#0B0B0B]">
          <CardHeader className="pb-2"><CardTitle className="text-[13px] font-medium text-[#A3A3A3]">Ingresos vs gastos · 7 días</CardTitle></CardHeader>
          <CardContent><FlowChart data={weekData} /></CardContent>
        </Card>
        <Card className="bg-[#0B0B0B]">
          <CardHeader className="pb-2"><CardTitle className="text-[13px] font-medium text-[#A3A3A3]">Ventas por método · {periodLabel}</CardTitle></CardHeader>
          <CardContent>
            <Donut data={[{ name: "Efectivo", value: cashIncome }, { name: "Yape", value: yapeIncome }].filter((d) => d.value > 0)} />
            <div className="mt-4 space-y-2 text-[13px]">
              <div className="flex justify-between"><span className="text-[#737373]">Efectivo</span><span className="text-[#F5F5F5] tabular-nums">{money(cashIncome)}</span></div>
              <div className="flex justify-between"><span className="text-[#737373]">Yape</span><span className="text-[#F5F5F5] tabular-nums">{money(yapeIncome)}</span></div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="bg-[#0B0B0B]">
          <CardHeader className="pb-2"><CardTitle className="text-[13px] font-medium text-[#A3A3A3]">Gastos por categoría · {periodLabel}</CardTitle></CardHeader>
          <CardContent>
            {expenseByCat.length ? (
              <>
                <Donut data={expenseByCat} />
                <div className="mt-4 space-y-2 text-[13px]">
                  {expenseByCat.slice(0, 5).map((c) => (
                    <div key={c.name} className="flex justify-between"><span className="text-[#737373] truncate pr-2">{c.name}</span><span className="text-[#F5F5F5] tabular-nums">{money(c.value)}</span></div>
                  ))}
                </div>
              </>
            ) : <p className="text-[13px] text-[#737373]">Sin gastos registrados hoy.</p>}
          </CardContent>
        </Card>

        <Card className="bg-[#0B0B0B]">
          <CardHeader className="pb-2"><CardTitle className="text-[13px] font-medium text-[#A3A3A3]">Estado de caja</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[13px] text-[#737373]">Salud</span>
                <span className={`text-[13px] font-medium tabular-nums ${health >= 80 ? "text-emerald-400" : health >= 50 ? "text-amber-400" : "text-[#FF00B8]"}`}>{health}/100</span>
              </div>
              <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden"><div className="h-full rounded-full" style={{ width: `${health}%`, backgroundColor: health >= 80 ? "#10B981" : health >= 50 ? "#F59E0B" : "#FF00B8" }} /></div>
            </div>
            <div className="space-y-2.5 text-[13px]">
              <PulseRow label="Estado" value={shift?.status === "OPEN" ? "Abierta" : shift?.status === "CLOSED" ? "Cerrada" : "Sin abrir"} accent={shift?.status === "OPEN" ? "#FF00B8" : undefined} />
              <PulseRow label="Apertura" value={shift ? fmtDateTime(shift.openedAt) : "—"} />
              <PulseRow label="Cierre" value={shift?.closedAt ? fmtDateTime(shift.closedAt) : "—"} />
              <PulseRow label="Esperado efectivo" value={shift ? money(Number(shift.expectedCashBalance)) : "—"} />
              <PulseRow label="Esperado Yape" value={shift ? money(Number(shift.expectedYapeBalance)) : "—"} />
              <PulseRow label="Movimientos hoy" value={String(todayMovements.length)} />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function Metric({ label, value, note, accent }: { label: string; value: string; note: string; accent?: string }) {
  return (
    <div className="bg-[#0B0B0B] p-5">
      <p className="text-[11px] uppercase tracking-[0.14em] text-[#737373]">{label}</p>
      <p className="text-[22px] leading-none font-semibold tracking-[-0.02em] mt-3 tabular-nums" style={{ color: accent || "#F5F5F5" }}>{value}</p>
      <p className="text-[12px] text-[#525252] mt-2 truncate">{note}</p>
    </div>
  )
}

function PulseRow({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1 border-b border-white/[0.04] last:border-0 last:pb-0">
      <span className="text-[#737373]">{label}</span>
      <span className="font-medium tabular-nums" style={{ color: accent || "#D4D4D4" }}>{value}</span>
    </div>
  )
}
