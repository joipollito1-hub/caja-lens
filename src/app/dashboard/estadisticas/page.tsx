import { db } from "@/lib/db"
import { money, fmtDate, startOfDayTz, endOfDayTz } from "@/lib/format"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { FlowChart, Donut } from "@/components/dashboard/dashboard-charts"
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
            <a key={p} href={`/dashboard/estadisticas?period=${p}${dateStr ? `&date=${dateStr}` : ""}`} className={`px-3 py-1.5 rounded-md text-xs font-medium border ${period === p ? "bg-[#FF00B8] text-white border-[#FF00B8]" : "border-white/10 text-[#A3A3A3] hover:text-[#F5F5F5]"}`}>
              {p === "day" ? "Día" : p === "month" ? "Mes" : "Año"}
            </a>
          ))}
          <form className="flex gap-2 items-center">
            <input type="hidden" name="period" value={period} />
            <input type="date" name="date" defaultValue={dateStr} className="h-8 rounded-md border border-white/10 bg-black/20 px-2 text-xs outline-none focus:border-[#FF00B8]/50" />
            <button className="h-8 px-3 rounded-md bg-white/10 text-xs text-[#F5F5F5] hover:bg-white/15">Ir</button>
          </form>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat title="Ingresos" value={money(income)} />
        <Stat title="Gastos de tienda" value={money(expense)} />
        <Stat title="Retiros personales" value={money(withdrawals)} />
        <Stat title="Total salido" value={money(expense + withdrawals)} />
        <Stat title="Flujo neto negocio" value={money(flow)} highlight />
        <Stat title="Flujo real (tras retiros)" value={money(flow - withdrawals)} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2 border-white/10 bg-[#0A0A0A]">
          <CardHeader><CardTitle className="text-base text-[#F5F5F5]">Ingresos vs gastos</CardTitle></CardHeader>
          <CardContent>{series.length ? <FlowChart data={series} /> : <p className="text-sm text-[#A3A3A3]">Sin datos en el período.</p>}</CardContent>
        </Card>
        <Card className="border-white/10 bg-[#0A0A0A]">
          <CardHeader><CardTitle className="text-base text-[#F5F5F5]">Ventas por método</CardTitle></CardHeader>
          <CardContent>
            <Donut data={[{ name: "Efectivo", value: cashSales }, { name: "Yape", value: yapeSales }].filter(d => d.value > 0)} />
            <div className="mt-2 space-y-1 text-sm"><div className="flex justify-between"><span className="text-[#A3A3A3]">Efectivo</span><span>{money(cashSales)}</span></div><div className="flex justify-between"><span className="text-[#A3A3A3]">Yape</span><span>{money(yapeSales)}</span></div></div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-white/10 bg-[#0A0A0A]">
        <CardHeader><CardTitle className="text-base text-[#F5F5F5]">Gastos por categoría</CardTitle></CardHeader>
        <CardContent>
          {cats.length ? (
            <div className="grid gap-6 lg:grid-cols-2">
              <Donut data={cats} />
              <div className="space-y-2 text-sm">
                {cats.map((c) => (
                  <div key={c.name} className="flex justify-between border-b border-white/5 pb-2"><span className="text-[#A3A3A3]">{c.name}</span><span className="text-[#F5F5F5] font-medium">{money(c.value)}</span></div>
                ))}
              </div>
            </div>
          ) : <p className="text-sm text-[#A3A3A3]">Sin gastos en el período.</p>}
        </CardContent>
      </Card>
    </div>
  )
}

function Stat({ title, value, highlight }: { title: string; value: string; highlight?: boolean }) {
  return <Card className="border-white/10 bg-[#0A0A0A]"><CardContent className="p-4"><p className="text-xs text-[#A3A3A3]">{title}</p><p className={`text-xl font-bold mt-1 ${highlight ? "text-[#FF00B8]" : "text-[#F5F5F5]"}`}>{value}</p></CardContent></Card>
}
