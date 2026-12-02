import { db } from "@/lib/db"
import { getAccountBalances, calcNetFlow, getShiftByDate, getCurrentOpenShift, getLatestShift } from "@/lib/finance"
import { money, fmtDate, fmtDateTime, startOfDayTz, endOfDayTz } from "@/lib/format"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { FlowChart, Donut } from "@/components/dashboard/dashboard-charts"
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, CreditCard, Lock, Plus, Wallet, Banknote } from "lucide-react"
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

  const [accounts, todayMovements, rangeMovements, recentMovements, todayShift, openShift, latestShift, weekMovements, lastClosedShift] = await Promise.all([
    getAccountBalances(),
    db.movement.findMany({ where: { date: { gte: start, lte: end }, status: "VALID" }, include: { account: true } }),
    db.movement.findMany({ where: { date: { gte: queryStart, lte: end }, status: "VALID" }, include: { account: true } }),
    db.movement.findMany({ where: { status: "VALID", type: { not: "OPENING" } }, orderBy: { createdAt: "desc" }, take: 6, include: { account: true } }),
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
          {fmtDate(now, "dd/MM/yyyy")} · <span className={shift?.status === "OPEN" ? "text-[#0A84FF]" : shift?.status === "CLOSED" ? "text-emerald-400" : "text-[#A3A3A3]"}>Caja {shift?.status === "OPEN" ? "abierta" : shift?.status === "CLOSED" ? "cerrada" : "sin abrir"}</span>
        </div>
      </div>

      {alerts.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2">
          {alerts.map((a, i) => (
            <div key={i} className={`rounded-xl border px-4 py-3 flex items-start gap-3 ${a.tone === "magenta" ? "border-[#0A84FF]/20 bg-[#0A84FF]/[0.04]" : "border-amber-500/20 bg-amber-500/[0.04]"}`}>
              <AlertTriangle className={`h-4 w-4 mt-0.5 shrink-0 ${a.tone === "magenta" ? "text-[#0A84FF]" : "text-amber-400"}`} />
              <p className="text-[13px] text-[#D4D4D4]">{a.text}</p>
            </div>
          ))}
        </div>
      )}

      {/* Aura Bank / Apple Wallet Layout */}
      <div className="grid gap-5 xl:grid-cols-12">
        {/* Columna principal (8 cols) */}
        <div className="xl:col-span-8 space-y-5">
          {/* Mis Cuentas + Tarjetas Visuales + Gráfica sutil de fondo */}
          <Card className="relative overflow-hidden p-6">
            {/* Gráfica estadística sutil de fondo */}
            <svg viewBox="0 0 600 180" preserveAspectRatio="none" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full opacity-30">
              <defs>
                <linearGradient id="dashBgArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0A84FF" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#0A84FF" stopOpacity="0" />
                </linearGradient>
              </defs>
              {(() => {
                const vals = weekData.map((d) => Math.max(0, d.ingresos - d.gastos))
                const maxV = Math.max(10, ...vals.map((v) => Math.abs(v)))
                const pts = vals.map((v, i) => {
                  const x = vals.length > 1 ? (i / (vals.length - 1)) * 600 : 300
                  const y = 145 - (Math.max(0, v) / maxV) * 95
                  return `${x.toFixed(1)},${y.toFixed(1)}`
                })
                const lineD = pts.length ? `M ${pts.join(" L ")}` : "M 0,120 L 600,120"
                const areaD = `${lineD} L 600,180 L 0,180 Z`
                return (
                  <>
                    {vals.map((v, i) => {
                      const x = vals.length > 1 ? 25 + (i / (vals.length - 1)) * 550 : 300
                      const h = 18 + (Math.max(0, v) / maxV) * 85
                      return (
                        <rect key={i} x={x - 3} y={165 - h} width="6" height={h} rx="3" fill={i % 2 === 0 ? "#30D158" : "#0A84FF"} opacity="0.24" />
                      )
                    })}
                    <path d={areaD} fill="url(#dashBgArea)" />
                    <path d={lineD} fill="none" stroke="#0A84FF" strokeWidth="2" strokeOpacity="0.55" />
                  </>
                )
              })()}
            </svg>

            <div className="relative z-10 flex items-center justify-between mb-5">
              <div>
                <h2 className="text-[15px] font-semibold text-white tracking-tight">Mis Cuentas</h2>
                <p className="text-xs text-[#71717A]">Dinero disponible en tiempo real</p>
              </div>
              <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium border ${
                shift?.status === "OPEN" ? "border-[#30D158]/30 bg-[#30D158]/10 text-[#30D158]" : "border-white/10 bg-white/[0.04] text-[#A1A1AA]"
              }`}>
                <span className={`h-1.5 w-1.5 rounded-full ${shift?.status === "OPEN" ? "bg-[#30D158]" : "bg-[#71717A]"}`} />
                Caja {shift?.status === "OPEN" ? "abierta" : shift?.status === "CLOSED" ? "cerrada" : "sin abrir"}
              </span>
            </div>

            <div className="relative z-10 grid gap-5 lg:grid-cols-12 items-center">
              <div className="lg:col-span-5 space-y-4">
                <div>
                  <span className="text-xs text-[#A1A1AA]">Balance Total</span>
                  <div className="mt-1 text-4xl font-semibold tracking-tight text-white tabular-nums">{money(accounts.total)}</div>
                  <div className="mt-1.5 flex items-center gap-2 text-xs">
                    <span className="text-[#30D158] font-medium tabular-nums">+{money(flow.income)}</span>
                    <span className="text-[#71717A]">ventas {periodLabel}</span>
                  </div>
                </div>

                <div className="pt-3 border-t border-white/[0.07] space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#71717A]">Por cobrar (fiado)</span>
                    <span className="text-[#FF9F0A] font-medium tabular-nums">{money(receivable)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#71717A]">Total ref. POS</span>
                    <span className="text-[#E4E4E7] font-medium tabular-nums">{money(totalReferencia)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#71717A]">Flujo neto ({periodLabel})</span>
                    <span className={`font-medium tabular-nums ${flow.net >= 0 ? "text-[#30D158]" : "text-[#FF453A]"}`}>{money(flow.net)}</span>
                  </div>
                </div>
              </div>

              {/* 3 Tarjetas estilo Wallet (Efectivo, Yape, Por cobrar) con efecto humo sutil */}
              <div className="lg:col-span-7 grid gap-3 sm:grid-cols-3">
                <div className="wallet-smoke wallet-smoke-green wallet-card-hover relative overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-emerald-500/20 via-[#16181D] to-[#0B0C10] p-4 shadow-xl">
                  <div className="relative z-10 flex items-center justify-between text-[10px] text-[#A1A1AA]">
                    <span className="font-medium text-white/90">CAJA LENS</span>
                    <Banknote className="h-3.5 w-3.5 text-[#30D158]" />
                  </div>
                  <div className="relative z-10 mt-4">
                    <span className="text-[10px] text-[#A1A1AA] block">Efectivo físico</span>
                    <span className="text-xl font-semibold text-white tabular-nums tracking-tight">{money(accounts.cash)}</span>
                  </div>
                  <div className="relative z-10 mt-3 flex items-center justify-between text-[9px] text-[#71717A] tracking-widest">
                    <span>•••• CASH</span>
                    <span className="text-[#30D158] font-medium">ACTIVO</span>
                  </div>
                </div>

                <div className="wallet-smoke wallet-card-hover relative overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-[#0A84FF]/25 via-[#151824] to-[#0B0C10] p-4 shadow-xl">
                  <div className="relative z-10 flex items-center justify-between text-[10px] text-[#A1A1AA]">
                    <span className="font-medium text-white/90">YAPE DIGITAL</span>
                    <CreditCard className="h-3.5 w-3.5 text-[#0A84FF]" />
                  </div>
                  <div className="relative z-10 mt-4">
                    <span className="text-[10px] text-[#A1A1AA] block">Billetera Yape</span>
                    <span className="text-xl font-semibold text-white tabular-nums tracking-tight">{money(accounts.yape)}</span>
                  </div>
                  <div className="relative z-10 mt-3 flex items-center justify-between text-[9px] text-[#71717A] tracking-widest">
                    <span>•••• YAPE</span>
                    <span className="text-[#0A84FF] font-medium">ONLINE</span>
                  </div>
                </div>

                <div className="wallet-smoke wallet-smoke-amber wallet-card-hover relative overflow-hidden rounded-2xl border border-amber-400/20 bg-gradient-to-br from-amber-500/20 via-[#1B1610] to-[#0B0907] p-4 shadow-xl">
                  <div className="relative z-10 flex items-center justify-between text-[10px] text-amber-200/80">
                    <span className="font-medium">POR COBRAR</span>
                    <Wallet className="h-3.5 w-3.5 text-[#FF9F0A]" />
                  </div>
                  <div className="relative z-10 mt-4">
                    <span className="text-[10px] text-[#A1A1AA] block">Fiado pendiente</span>
                    <span className="text-xl font-semibold text-[#FF9F0A] tabular-nums tracking-tight">{money(receivable)}</span>
                  </div>
                  <div className="relative z-10 mt-3 flex items-center justify-between text-[9px] text-amber-200/40 tracking-widest">
                    <span>•••• FIADO</span>
                    <span className="text-[#FF9F0A] font-medium">CRÉDITO</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Actions estilo Aura Bank */}
            <div className="mt-6 pt-5 border-t border-white/[0.07] grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <Link href="/dashboard/registro" className="flex items-center justify-center gap-2 rounded-xl bg-[#0A84FF] hover:bg-[#0077ED] text-white text-xs font-medium py-2.5 px-3 transition-colors shadow-sm">
                <Plus className="h-3.5 w-3.5" /> Registrar
              </Link>
              <Link href="/dashboard/billetera" className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] text-white text-xs font-medium py-2.5 px-3 transition-colors">
                <Wallet className="h-3.5 w-3.5 text-[#0A84FF]" /> Mi Billetera
              </Link>
              <Link href="/dashboard/ventas" className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] text-white text-xs font-medium py-2.5 px-3 transition-colors">
                <Banknote className="h-3.5 w-3.5 text-[#30D158]" /> Ventas hoy
              </Link>
              <Link href="/dashboard/cierre" className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] text-white text-xs font-medium py-2.5 px-3 transition-colors">
                <Lock className="h-3.5 w-3.5 text-[#FF9F0A]" /> Cerrar caja
              </Link>
            </div>
          </Card>

          {/* Gastos de la Tienda + Spending Bar */}
          <Card>
            <CardHeader className="pb-3 flex flex-row flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-[14px] font-semibold text-white">Gastos de la Tienda · Hoy / Mes / Año</CardTitle>
                <p className="text-[11px] text-[#71717A] mt-0.5">Gastos operativos del negocio separados de tus retiros personales</p>
              </div>
              <div className="flex items-center gap-3 text-[11px]">
                <Link href="/dashboard/billetera" className="font-medium text-[#0A84FF] hover:underline whitespace-nowrap">Mi Billetera →</Link>
                <Link href="/dashboard/estadisticas" className="font-medium text-[#A1A1AA] hover:text-white whitespace-nowrap">Estadísticas →</Link>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Spending Pill Bar estilo Apple Wallet */}
              {(() => {
                const tot = Math.max(1, flow.expense + flow.withdrawals)
                return (
                  <div className="flex items-center gap-1.5 h-3 w-full rounded-full overflow-hidden bg-white/[0.04] p-0.5">
                    <div className="h-full rounded-full bg-[#0A84FF]" style={{ width: `${(flow.expense / tot) * 100}%` }} title="Gastos de tienda" />
                    <div className="h-full rounded-full bg-[#FF9F0A]" style={{ width: `${(flow.withdrawals / tot) * 100}%` }} title="Retiros personales" />
                  </div>
                )
              })()}

              <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] grid divide-y md:divide-y-0 md:divide-x divide-white/[0.07] md:grid-cols-3 overflow-hidden">
                {[
                  { title: "Hoy", sub: fmtDate(start, "dd/MM/yyyy"), f: dayFlow, active: period === "day", extra: dayFlow.income > 0 && (dayFlow.expense + dayFlow.withdrawals) > dayFlow.income ? "Salidas superan ventas hoy" : null },
                  { title: "Este mes", sub: fmtDate(start, "MM/yyyy"), f: monthFlow, active: period === "month", extra: `${monthExpenseRatio}% de ventas${monthExpenseDelta !== null ? ` · ${monthExpenseDelta > 0 ? `+${monthExpenseDelta}%` : `${monthExpenseDelta}%`} vs. mes ant.` : ""}` },
                  { title: "Este año", sub: yearStr, f: yearFlow, active: period === "year", extra: yearFlow.income > 0 ? `${Math.round((yearFlow.expense / yearFlow.income) * 100)}% de ventas del año` : null },
                ].map((item) => {
                  const totalSalido = item.f.expense + item.f.withdrawals
                  return (
                    <div key={item.title} className={`p-4 transition-colors ${item.active ? "bg-[#0A84FF]/[0.07]" : "bg-transparent"}`}>
                      <div className="flex items-center justify-between">
                        <span className="text-[12px] font-medium text-[#E5E5E5]">{item.title}</span>
                        <span className="text-[11px] text-[#737373] tabular-nums">{item.sub}</span>
                      </div>
                      <div className="mt-2 flex items-baseline justify-between gap-2">
                        <div>
                          <span className="text-[10px] uppercase tracking-wider text-[#737373] block">Gasto tienda</span>
                          <span className="text-xl font-semibold tracking-tight text-white tabular-nums">{money(item.f.expense)}</span>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] uppercase tracking-wider text-[#737373] block">Total salido</span>
                          <span className="text-xs font-medium text-[#A3A3A3] tabular-nums">{money(totalSalido)}</span>
                        </div>
                      </div>
                      {item.extra && <p className="mt-1.5 text-[11px] text-[#A3A3A3]">{item.extra}</p>}
                      <div className="mt-3 pt-2.5 border-t border-white/[0.06] grid grid-cols-2 gap-2 text-[11px]">
                        <div>
                          <span className="text-[#737373] block">Retiros</span>
                          <span className="text-[#FF9F0A] font-medium tabular-nums">{money(item.f.withdrawals)}</span>
                        </div>
                        <div>
                          <span className="text-[#737373] block">Ganancia</span>
                          <span className={`font-medium tabular-nums ${item.f.net >= 0 ? "text-[#30D158]" : "text-[#FF453A]"}`}>{money(item.f.net)}</span>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <span className="text-[#A3A3A3]">
                  Fórmula ({periodLabel}): <strong className="text-white tabular-nums">{money(flow.income)}</strong> ventas − <strong className="text-white tabular-nums">{money(flow.expense)}</strong> tienda = <strong className={flow.net >= 0 ? "text-[#30D158] tabular-nums" : "text-[#FF453A] tabular-nums"}>{money(flow.net)}</strong> ganancia
                </span>
                <span className="text-[#737373] tabular-nums">
                  Tras retiros ({money(flow.withdrawals)}): <strong className="text-[#E5E5E5]">{money(flow.net - flow.withdrawals)}</strong>
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-[13px] font-medium text-[#A1A1AA]">Ingresos vs gastos · 7 días</CardTitle></CardHeader>
            <CardContent><FlowChart data={weekData} /></CardContent>
          </Card>
        </div>

        {/* Columna derecha (4 cols): Movimientos recientes estilo banco + Estado de caja */}
        <div className="xl:col-span-4 space-y-5">
          <Card className="p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-[14px] font-semibold text-white">Movimientos recientes</h3>
              <Link href="/dashboard/movimientos" className="text-[11px] text-[#0A84FF] hover:underline">Ver todos</Link>
            </div>
            <div className="space-y-2.5">
              {recentMovements.length === 0 ? (
                <p className="text-xs text-[#71717A] py-4">Sin movimientos recientes.</p>
              ) : (
                recentMovements.map((m) => {
                  const isIn = ["INCOME", "TRANSFER_IN", "ADJUSTMENT", "CREDIT_COLLECTION"].includes(m.type)
                  return (
                    <div key={m.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${isIn ? "bg-[#30D158]/15 text-[#30D158]" : "bg-[#FF453A]/15 text-[#FF453A]"}`}>
                          {isIn ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-white truncate">{m.description || m.category}</p>
                          <p className="text-[10px] text-[#71717A]">{fmtDate(m.date, "dd/MM")} · {m.time} · {m.method}</p>
                        </div>
                      </div>
                      <span className={`text-xs font-semibold tabular-nums shrink-0 ${isIn ? "text-[#30D158]" : "text-[#FF453A]"}`}>
                        {isIn ? "+" : "-"}{money(Number(m.amount))}
                      </span>
                    </div>
                  )
                })
              )}
            </div>
          </Card>

          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-[13px] font-medium text-[#A1A1AA]">Ventas por método · {periodLabel}</CardTitle></CardHeader>
            <CardContent>
              <Donut data={[{ name: "Efectivo", value: cashIncome }, { name: "Yape", value: yapeIncome }].filter((d) => d.value > 0)} />
              <div className="mt-4 space-y-2 text-[13px]">
                <div className="flex justify-between"><span className="text-[#71717A]">Efectivo</span><span className="text-white tabular-nums">{money(cashIncome)}</span></div>
                <div className="flex justify-between"><span className="text-[#71717A]">Yape</span><span className="text-white tabular-nums">{money(yapeIncome)}</span></div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-[13px] font-medium text-[#A1A1AA]">Estado de caja</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[13px] text-[#71717A]">Salud</span>
                  <span className={`text-[13px] font-medium tabular-nums ${health >= 80 ? "text-[#30D158]" : health >= 50 ? "text-[#FF9F0A]" : "text-[#FF453A]"}`}>{health}/100</span>
                </div>
                <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden"><div className="h-full rounded-full" style={{ width: `${health}%`, backgroundColor: health >= 80 ? "#30D158" : health >= 50 ? "#FF9F0A" : "#FF453A" }} /></div>
              </div>
              <div className="space-y-2 text-[12px]">
                <PulseRow label="Apertura" value={shift ? fmtDateTime(shift.openedAt) : "—"} />
                <PulseRow label="Esperado efectivo" value={shift ? money(Number(shift.expectedCashBalance)) : "—"} />
                <PulseRow label="Esperado Yape" value={shift ? money(Number(shift.expectedYapeBalance)) : "—"} />
                <PulseRow label="Movimientos hoy" value={String(todayMovements.length)} />
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

function Metric({ label, value, note, accent }: { label: string; value: string; note: string; accent?: string }) {
  return (
    <div className="bg-white/[0.035] backdrop-blur-2xl p-5">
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
