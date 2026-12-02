import { getShiftByDate, getCurrentOpenShift, getLatestShift, getAccountBalances, calcNetFlow } from "@/lib/finance"
import { db } from "@/lib/db"
import { money, fmtDate, startOfDayTz, endOfDayTz } from "@/lib/format"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import OpenShiftForm from "./open-shift-form"
import { CreditCollectionForm } from "./credit-forms"
import Link from "next/link"
import { Banknote, ArrowRightLeft, Receipt, Lock, ClipboardList } from "lucide-react"

export const dynamic = "force-dynamic"

export default async function RegistroPage() {
  const now = new Date()
  const todayShift = await getShiftByDate(now)
  const openShift = await getCurrentOpenShift()
  const lastClosed = (!todayShift && !openShift) ? await getLatestShift() : null
  const shift = todayShift || openShift
  const balances = await getAccountBalances()
  const dayRef = shift ? new Date(shift.date) : now
  const movements = await db.movement.findMany({ where: { date: { gte: startOfDayTz(dayRef), lte: endOfDayTz(dayRef) }, status: "VALID" } })
  const flow = calcNetFlow(movements)
  const carryReceivable = Number((lastClosed as any)?.realReceivableBalance ?? (lastClosed as any)?.expectedReceivableBalance ?? 0)
  const shiftReceivable = Number((shift as any)?.expectedReceivableBalance ?? (shift as any)?.openingReceivableBalance ?? carryReceivable)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#F5F5F5]">Registro diario</h1>
        <p className="text-[#A3A3A3] text-sm">Control del día. Cada operación se registra en su módulo para evitar errores.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Mini title="Estado de caja" value={shift?.status === "OPEN" ? "Abierta" : shift?.status === "CLOSED" ? "Cerrada" : "Sin abrir"} accent={shift?.status === "OPEN" ? "#0A84FF" : shift?.status === "CLOSED" ? "#10B981" : "#A3A3A3"} />
        <Mini title="Ventas del día" value={money(flow.income)} />
        <Mini title="Gastos operativos" value={money(flow.expense)} />
        <Mini title="Retiros personales" value={money(flow.withdrawals)} />
        <Mini title="Por cobrar" value={money(shiftReceivable)} accent="#F59E0B" />
      </div>

      {!shift && (
        <Card className="border-[#0A84FF]/20 bg-white/[0.035] backdrop-blur-2xl">
          <CardHeader><CardTitle className="text-base text-[#0A84FF]">Abrir caja</CardTitle></CardHeader>
          <CardContent><OpenShiftForm defaultCash={balances.cash} defaultYape={balances.yape} defaultReceivable={carryReceivable} /></CardContent>
        </Card>
      )}

      {shift?.status === "OPEN" && (
        <>
          <Card className="border-[#0A84FF]/20 bg-white/[0.035] backdrop-blur-2xl">
            <CardHeader><CardTitle className="text-base text-[#0A84FF]">Caja abierta</CardTitle></CardHeader>
            <CardContent className="text-sm text-[#A3A3A3] space-y-2">
              <p>Fecha del turno: <span className="text-[#F5F5F5]">{fmtDate(shift.date, "dd/MM/yyyy")}</span></p>
              <p>Saldo inicial efectivo: <span className="text-[#F5F5F5]">{money(Number(shift.openingCashBalance))}</span></p>
              <p>Saldo inicial Yape: <span className="text-[#F5F5F5]">{money(Number(shift.openingYapeBalance))}</span></p>
              <p>Por cobrar inicial: <span className="text-amber-400">{money(Number((shift as any).openingReceivableBalance ?? 0))}</span></p>
              <p>Por cobrar actual: <span className="text-amber-400 font-medium">{money(shiftReceivable)}</span></p>
              <p>Registra operaciones en sus módulos. Al terminar, ve a <Link href="/dashboard/cierre" className="text-[#0A84FF] hover:underline font-medium">Cierre de caja</Link> para cerrar manualmente.</p>
            </CardContent>
          </Card>
          <div className="max-w-md">
            <CreditCollectionForm />
          </div>
        </>
      )}

      {shift?.status === "CLOSED" && (
        <Card className="border-emerald-500/20 bg-white/[0.035] backdrop-blur-2xl">
          <CardHeader><CardTitle className="text-base text-emerald-400">Caja cerrada</CardTitle></CardHeader>
          <CardContent className="text-sm text-[#A3A3A3]">
            El día {fmtDate(shift.date)} está cerrado. Diferencia efectivo: <span className={Number(shift.cashDifference) === 0 ? "text-emerald-400" : "text-[#0A84FF]"}>{money(Number(shift.cashDifference))}</span>, Yape: <span className={Number(shift.yapeDifference) === 0 ? "text-emerald-400" : "text-[#0A84FF]"}>{money(Number(shift.yapeDifference))}</span>.
          </CardContent>
        </Card>
      )}

      {!shift && lastClosed?.status === "CLOSED" && (
        <Card className="border-white/10 bg-white/[0.035] backdrop-blur-2xl">
          <CardHeader><CardTitle className="text-base text-[#A3A3A3]">Último cierre</CardTitle></CardHeader>
          <CardContent className="text-sm text-[#A3A3A3]">
            {fmtDate(lastClosed.date, "dd/MM/yyyy")} cerrado. Efec. {money(Number(lastClosed.realCashBalance))} · Yape {money(Number(lastClosed.realYapeBalance))} · Dif. {money(Number(lastClosed.cashDifference ?? 0) + Number(lastClosed.yapeDifference ?? 0))}.
          </CardContent>
        </Card>
      )}

      <div>
        <h2 className="text-sm font-semibold text-[#A3A3A3] uppercase tracking-wider mb-3">Registrar en el módulo correcto</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <QuickLink href="/dashboard/ventas" icon={<Banknote className="h-5 w-5" />} title="Ventas del día" desc="Ventas consolidadas por efectivo/Yape/otros." />
          <QuickLink href="/dashboard/gastos" icon={<Receipt className="h-5 w-5" />} title="Gastos y retiros" desc="Gasto operativo o retiro personal." />
          <QuickLink href="/dashboard/transferencias" icon={<ArrowRightLeft className="h-5 w-5" />} title="Transferencias" desc="Mover entre Efectivo y Yape." />
          <QuickLink href="/dashboard/cierre" icon={<Lock className="h-5 w-5" />} title="Cierre de caja" desc="Contar real, comparar y cerrar el día." />
        </div>
      </div>

      <Card className="border-white/10 bg-white/[0.035] backdrop-blur-2xl">
        <CardHeader><CardTitle className="text-base text-[#F5F5F5] flex items-center gap-2"><ClipboardList className="h-4 w-4 text-[#0A84FF]" /> Regla rápida</CardTitle></CardHeader>
        <CardContent className="text-sm text-[#A3A3A3] space-y-1">
          <p><span className="text-[#F5F5F5]">Venta</span> → Ventas del día. <span className="text-[#F5F5F5]">Gasto negocio</span> → Gastos y retiros. <span className="text-[#F5F5F5]">Plata para ti</span> → Retiro personal. <span className="text-[#F5F5F5]">Mover entre cuentas</span> → Transferencias.</p>
          <p>Saldo actual: Efectivo {money(balances.cash)} · Yape {money(balances.yape)} · Total {money(balances.total)}</p>
        </CardContent>
      </Card>
    </div>
  )
}

function Mini({ title, value, accent }: { title: string; value: string; accent?: string }) {
  return <Card className="border-white/10 bg-white/[0.035] backdrop-blur-2xl"><CardContent className="p-4"><p className="text-xs text-[#A3A3A3]">{title}</p><p className="text-lg font-bold mt-1" style={{ color: accent || "#F5F5F5" }}>{value}</p></CardContent></Card>
}

function QuickLink({ href, icon, title, desc }: { href: string; icon: React.ReactNode; title: string; desc: string }) {
  return (
    <Link href={href} className="block rounded-lg border border-white/10 bg-white/[0.035] backdrop-blur-2xl p-4 hover:border-[#0A84FF]/40 hover:bg-[#0A84FF]/[0.03] transition">
      <div className="w-9 h-9 rounded-lg bg-[#0A84FF]/10 text-[#0A84FF] flex items-center justify-center mb-3">{icon}</div>
      <p className="font-semibold text-[#F5F5F5]">{title}</p>
      <p className="text-xs text-[#A3A3A3] mt-1">{desc}</p>
    </Link>
  )
}
