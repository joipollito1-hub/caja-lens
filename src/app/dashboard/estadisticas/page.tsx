import { db } from "@/lib/db"
import { money, fmtDate, startOfDayTz, endOfDayTz } from "@/lib/format"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { FlowChart, Donut } from "@/components/dashboard/dashboard-charts"
import { DollarSign, Store, TrendingUp, ArrowUpRight, Wallet } from "lucide-react"
import { getCurrentOpenShift, getLatestShift } from "@/lib/finance"

export const dynamic = "force-dynamic"

function rangeFor(period: string, dateStr?: string) {
  const base = dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? new Date(dateStr + "T12:00:00") : new Date()
  if (period === "year") {
    const start = new Date(base.getFullYear(), 0, 1)
    const end = new Date(base.getFullYear(), 11, 31, 23, 59, 59, 999)
    return { start, end, label: `${base.getFullYear()}` }
  }
  if (period === "month") {
    const start = new Date(base.getFullYear(), base.getMonth(), 1)
    const end = new Date(base.getFullYear(), base.getMonth() + 1, 0, 23, 59, 59, 999)
    return { start, end, label: fmtDate(base, "MM/yyyy") }
  }
  return { start: startOfDayTz(base), end: endOfDayTz(base), label: fmtDate(base, "dd/MM/yyyy") }
}

export default async function EstadisticasPage({ searchParams }: { searchParams: { period?: string; date?: string } }) {
  const period = ["day", "month", "year"].includes(searchParams.period || "") ? searchParams.period! : "month"
  let dateStr = searchParams.date || ""
  if (!dateStr && period === "day") {
    const open = await getCurrentOpenShift()
    const ref = open || await getLatestShift()
    if (ref) dateStr = fmtDate(ref.date, "yyyy-MM-dd")
  }
  const { start, end, label } = rangeFor(period, dateStr)

  const movements = await db.movement.findMany({ where: { date: { gte: start, lte: end }, status: "VALID" }, include: { account: true } })

  let income = 0, expense = 0, withdrawals = 0, cashSales = 0, yapeSales = 0
  const cat: Record<string, number> = {}
  const byDay: Record<string, { income: number; expense: number }> = {}

  for (const m of movements) {
    const amt = Number(m.amount)
    const k = fmtDate(m.date, period === "year" ? "MM/yyyy" : "dd/MM")
    byDay[k] ||= { income: 0, expense: 0 }
    if (m.type === "INCOME") {
      income += amt; byDay[k].income += amt
      if (m.account.type === "CASH") cashSales += amt
      if (m.account.type === "YAPE") yapeSales += amt
    } else if (m.type === "EXPENSE") {
      expense += amt; byDay[k].expense += amt
      cat[m.category] = (cat[m.category] || 0) + amt
    } else if (m.type === "WITHDRAWAL") {
      withdrawals += amt; byDay[k].expense += amt
      cat[`Retiro: ${m.category}`] = (cat[`Retiro: ${m.category}`] || 0) + amt
    }
  }

  const flow = income - expense
  const series = Object.entries(byDay).map(([date, v]) => ({ date, ...v }))
  const cats = Object.entries(cat).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F5F5F5]">Estadísticas</h1>
          <p className="text-[#A3A3A3] text-sm">Período: {label}</p>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          {["day", "month", "year"].map((p) => (
            <a key={p} href={`/dashboard/estadisticas?period=${p}${dateStr ? `&date=${dateStr}` : ""}`} className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${period === p ? "bg-[#0A84FF] text-white border-[#0A84FF]" : "border-white/10 text-[#A1A1AA] hover:text-white bg-white/[0.03]"}`}>
              {p === "day" ? "Día" : p === "month" ? "Mes" : "Año"}
            </a>
          ))}
          <form className="flex gap-2 items-center">
            <input type="hidden" name="period" value={period} />
            <input type="date" name="date" defaultValue={dateStr} className="h-8 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 text-xs outline-none focus:border-[#0A84FF]/50" />
            <button className="h-8 px-3 rounded-lg bg-white/10 text-xs text-white hover:bg-white/15">Ir</button>
          </form>
        </div>
      </div>

      {/* Row 1: 4 KPI Cards estilo SaaSPro con icono a la derecha */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat title="Ingresos totales" value={money(income)} note={`Efec. ${money(cashSales)} · Yape ${money(yapeSales)}`} icon={<DollarSign className="w-4 h-4 text-violet-400" />} iconBg="bg-violet-500/15" />
        <Stat title="Gastos de tienda" value={money(expense)} note="Operativos del negocio" icon={<Store className="w-4 h-4 text-[#0A84FF]" />} iconBg="bg-[#0A84FF]/15" />
        <Stat title="Total salido" value={money(expense + withdrawals)} note={`Retiros: ${money(withdrawals)}`} icon={<ArrowUpRight className="w-4 h-4 text-[#FF9F0A]" />} iconBg="bg-[#FF9F0A]/15" />
        <Stat title="Flujo real (tras retiros)" value={money(flow - withdrawals)} note={`Negocio: ${money(flow)}`} icon={<TrendingUp className="w-4 h-4 text-[#30D158]" />} iconBg="bg-[#30D158]/15" highlight />
      </div>

      {/* Row 2: 8 cols AreaChart + 4 cols Donut Breakdown */}
      <div className="grid gap-5 xl:grid-cols-12">
        <Card className="xl:col-span-8 p-6">
          <div className="flex items-start justify-between mb-4">
            <div>
              <p className="text-xs text-[#A1A1AA]">Resumen de ingresos vs gastos</p>
              <p className="text-2xl font-semibold text-white tabular-nums mt-1">{money(income)}</p>
            </div>
            <span className="text-[11px] px-2.5 py-1 rounded-lg border border-white/10 bg-white/[0.04] text-[#A1A1AA]">
              {period === "day" ? "Hoy" : period === "month" ? "Este mes" : "Este año"}
            </span>
          </div>
          {series.length ? <FlowChart data={series} /> : <p className="text-sm text-[#71717A]">Sin datos en el período.</p>}
        </Card>

        <Card className="xl:col-span-4 p-6 flex flex-col justify-between">
          <div>
            <h3 className="text-[14px] font-semibold text-white mb-4">Desglose por método</h3>
            <Donut data={[{ name: "Efectivo", value: cashSales }, { name: "Yape", value: yapeSales }].filter(d => d.value > 0)} />
          </div>
          <div className="mt-4 space-y-2.5 text-xs pt-3 border-t border-white/[0.07]">
            {[
              { label: "Efectivo", val: cashSales, color: "bg-[#0A84FF]" },
              { label: "Yape", val: yapeSales, color: "bg-[#30D158]" },
            ].map((m) => {
              const tot = Math.max(1, cashSales + yapeSales)
              const pct = ((m.val / tot) * 100).toFixed(1)
              return (
                <div key={m.label} className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-[#A1A1AA]"><span className={`w-2 h-2 rounded-full ${m.color}`} />{m.label}</span>
                  <span className="text-white font-medium tabular-nums">{money(m.val)} <span className="text-[#71717A] ml-1">{pct}%</span></span>
                </div>
              )
            })}
          </div>
        </Card>
      </div>

      {/* Row 3: Top Categorías con barras de color + Resumen de salidas */}
      <div className="grid gap-5 xl:grid-cols-12">
        <Card className="xl:col-span-6 p-6">
          <h3 className="text-[14px] font-semibold text-white mb-4">Top categorías de gasto</h3>
          {cats.length ? (
            <div className="space-y-4">
              {(() => {
                const totalCat = Math.max(1, cats.reduce((s, c) => s + c.value, 0))
                const barColors = ["bg-violet-500", "bg-[#0A84FF]", "bg-teal-400", "bg-[#FF9F0A]", "bg-rose-400"]
                return cats.slice(0, 6).map((c, idx) => {
                  const pct = (c.value / totalCat) * 100
                  return (
                    <div key={c.name} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#E4E4E7] font-medium truncate pr-2">{c.name}</span>
                        <span className="text-white tabular-nums font-medium">
                          {money(c.value)} <span className="text-[#71717A] ml-1.5">{pct.toFixed(1)}%</span>
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-white/[0.06] overflow-hidden">
                        <div className={`h-full rounded-full ${barColors[idx % barColors.length]}`} style={{ width: `${Math.min(100, pct)}%` }} />
                      </div>
                    </div>
                  )
                })
              })()}
            </div>
          ) : <p className="text-sm text-[#71717A]">Sin gastos en el período.</p>}
        </Card>

        <Card className="xl:col-span-6 p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-[14px] font-semibold text-white flex items-center gap-2"><Wallet className="w-4 h-4 text-[#0A84FF]" /> Balance del período</h3>
          </div>
          <div className="space-y-3 text-xs">
            {[
              { label: "Ingresos (ventas + abonos)", val: money(income), color: "text-[#30D158]" },
              { label: "Gastos operativos de tienda", val: money(expense), color: "text-white" },
              { label: "Retiros personales", val: money(withdrawals), color: "text-[#FF9F0A]" },
              { label: "Total salido (tienda + retiros)", val: money(expense + withdrawals), color: "text-[#FF453A]" },
              { label: "Flujo neto del negocio", val: money(flow), color: flow >= 0 ? "text-[#30D158]" : "text-[#FF453A]" },
              { label: "Flujo real disponible (tras retiros)", val: money(flow - withdrawals), color: "text-white font-semibold" },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between py-2 border-b border-white/[0.06] last:border-0">
                <span className="text-[#A1A1AA]">{row.label}</span>
                <span className={`tabular-nums font-medium ${row.color}`}>{row.val}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}

function Stat({ title, value, note, icon, iconBg, highlight }: { title: string; value: string; note?: string; icon?: React.ReactNode; iconBg?: string; highlight?: boolean }) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-[#A1A1AA]">{title}</p>
          <p className={`text-2xl font-semibold mt-1.5 tabular-nums tracking-tight ${highlight ? "text-[#30D158]" : "text-white"}`}>{value}</p>
          {note && <p className="text-[11px] text-[#71717A] mt-1.5 truncate">{note}</p>}
        </div>
        {icon && <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconBg || "bg-white/[0.06]"}`}>{icon}</div>}
      </div>
    </Card>
  )
}
}
