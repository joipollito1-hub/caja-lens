import { db } from "@/lib/db"
import { getShiftByDate, getCurrentOpenShift, getLatestShift, computeExpectedBalances } from "@/lib/finance"
import { money, fmtDate } from "@/lib/format"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import CierreForm from "./cierre-form"

export const dynamic = "force-dynamic"

export default async function CierrePage() {
  const now = new Date()
  const todayShift = await getShiftByDate(now)
  const openShift = await getCurrentOpenShift()
  const shift = todayShift || openShift
  let expected = { expectedCash: 0, expectedYape: 0, expectedReceivable: 0 }
  if (shift) {
    try { expected = await computeExpectedBalances(shift.id) as any } catch {}
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-[#F5F5F5]">Cierre de caja</h1>
        <p className="text-[#A3A3A3] text-sm">Cierre profesional con diferencia automática. Día cerrado = edición bloqueada.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Mini title="Estado" value={shift?.status === "OPEN" ? "Abierta" : shift?.status === "CLOSED" ? "Cerrada" : "Sin abrir"} accent={shift?.status === "OPEN" ? "#0A84FF" : shift?.status === "CLOSED" ? "#10B981" : undefined} />
        <Mini title="Fecha del turno" value={shift ? fmtDate(shift.date, "dd/MM/yyyy") : fmtDate(now, "dd/MM/yyyy")} />
        <Mini title="Esperado efectivo" value={money(shift ? expected.expectedCash : 0)} />
        <Mini title="Esperado Yape" value={money(shift ? expected.expectedYape : 0)} />
        <Mini title="Esperado por cobrar" value={money(shift ? expected.expectedReceivable : 0)} accent="#F59E0B" />
      </div>

      {shift?.status === "CLOSED" ? (
        <Card className="border-emerald-500/20 bg-white/[0.035] backdrop-blur-2xl">
          <CardHeader><CardTitle className="text-base text-emerald-400">Caja cerrada</CardTitle></CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 text-sm">
            <Row label="Efectivo real" value={money(Number(shift.realCashBalance))} />
            <Row label="Yape real" value={money(Number(shift.realYapeBalance))} />
            <Row label="Diferencia efectivo" value={money(Number(shift.cashDifference))} accent={Number(shift.cashDifference) !== 0 ? "#0A84FF" : "#10B981"} />
            <Row label="Diferencia Yape" value={money(Number(shift.yapeDifference))} accent={Number(shift.yapeDifference) !== 0 ? "#0A84FF" : "#10B981"} />
            <Row label="Por cobrar real" value={money(Number((shift as any).realReceivableBalance ?? 0))} />
            <Row label="Diferencia por cobrar" value={money(Number((shift as any).receivableDifference ?? 0))} accent={Number((shift as any).receivableDifference ?? 0) !== 0 ? "#0A84FF" : "#10B981"} />
            <div className="sm:col-span-2 text-[#A3A3A3]">Notas: {shift.notes || "—"}</div>
          </CardContent>
        </Card>
      ) : (
        <CierreForm expectedCash={expected.expectedCash} expectedYape={expected.expectedYape} expectedReceivable={expected.expectedReceivable} hasShift={!!shift && shift.status === "OPEN"} shiftDate={shift ? fmtDate(shift.date, "yyyy-MM-dd") : fmtDate(now, "yyyy-MM-dd")} />
      )}
    </div>
  )
}

function Mini({ title, value, accent }: { title: string; value: string; accent?: string }) {
  return (
    <Card className="border-white/10 bg-white/[0.035] backdrop-blur-2xl"><CardContent className="p-4"><p className="text-xs text-[#A3A3A3]">{title}</p><p className="text-lg font-bold mt-1" style={{ color: accent || "#F5F5F5" }}>{value}</p></CardContent></Card>
  )
}
function Row({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return <div className="flex justify-between border-b border-white/5 py-2"><span className="text-[#A3A3A3]">{label}</span><span className="font-medium" style={{ color: accent || "#F5F5F5" }}>{value}</span></div>
}
