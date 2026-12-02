import { redirect } from "next/navigation"
import { getSession } from "@/lib/auth"
import { db } from "@/lib/db"
import { getShiftByDate, getCurrentOpenShift } from "@/lib/finance"
import { money, fmtDate, fmtDateTime } from "@/lib/format"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ShieldCheck, AlertTriangle } from "lucide-react"
import { CorrectMovementButton, CorrectOpeningForm, DeleteDayForm, AdjustmentForm } from "./correction-forms"
import VoidButton from "../movimientos/void-button"

export const dynamic = "force-dynamic"

const TYPE_LABELS: Record<string, string> = {
  INCOME: "Ingreso", EXPENSE: "Gasto", WITHDRAWAL: "Retiro personal", TRANSFER_IN: "Transferencia entrante",
  TRANSFER_OUT: "Transferencia saliente", ADJUSTMENT: "Ajuste", OPENING: "Apertura", CLOSING: "Cierre",
  CREDIT_SALE: "Fiado", CREDIT_COLLECTION: "Cobro fiado",
}

export default async function CorreccionesPage() {
  const session = await getSession()
  if (!session || session.role !== "ADMIN") redirect("/dashboard")

  const now = new Date()
  const todayShift = await getShiftByDate(now)
  const openShift = await getCurrentOpenShift()
  const shift = todayShift || openShift

  const movements = shift
    ? await db.movement.findMany({
        where: { shiftId: shift.id },
        include: { account: true, createdBy: true },
        orderBy: [{ createdAt: "asc" }],
      })
    : []

  const isOpen = shift?.status === "OPEN"

  return (
    <div className="space-y-6 max-w-[1400px]">
      <div>
        <h1 className="text-2xl font-bold text-[#F5F5F5]">Correcciones</h1>
        <p className="text-[#A3A3A3] text-sm">
          Solo administrador. Nada se borra en silencio: cada cambio queda en auditoría con motivo, usuario y hora.
        </p>
      </div>

      <div className="grid gap-3 md:grid-cols-3 text-sm">
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] p-4 flex gap-3">
          <ShieldCheck className="h-4 w-4 text-emerald-400 mt-0.5 shrink-0" />
          <p className="text-[#D4D4D4]">Caja <span className="text-[#F5F5F5] font-medium">abierta</span>: corrige montos, anula o borra el día completo.</p>
        </div>
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.04] p-4 flex gap-3">
          <AlertTriangle className="h-4 w-4 text-amber-400 mt-0.5 shrink-0" />
          <p className="text-[#D4D4D4]">Caja <span className="text-[#F5F5F5] font-medium">cerrada</span>: la historia no se toca. Usa un ajuste auditado.</p>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.035] backdrop-blur-2xl p-4 flex gap-3">
          <AlertTriangle className="h-4 w-4 text-[#737373] mt-0.5 shrink-0" />
          <p className="text-[#D4D4D4]">Si el error fue al <span className="text-[#F5F5F5] font-medium">abrir caja</span>, corrige la apertura: recalcula todo.</p>
        </div>
      </div>

      {!shift && (
        <Card className="border-white/10 bg-white/[0.035] backdrop-blur-2xl">
          <CardContent className="p-6 text-sm text-[#A3A3A3]">
            No hay caja registrada. Abre el día en <span className="text-[#0A84FF]">Registro diario</span> y vuelve aquí.
          </CardContent>
        </Card>
      )}

      {shift && (
        <Card className="border-white/10 bg-white/[0.035] backdrop-blur-2xl">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base text-[#F5F5F5]">
              Caja del {fmtDate(shift.date, "dd/MM/yyyy")}
              <span className={`ml-3 text-xs px-2 py-0.5 rounded-full border ${isOpen ? "border-[#0A84FF]/40 text-[#0A84FF]" : "border-emerald-500/40 text-emerald-400"}`}>
                {isOpen ? "Abierta" : "Cerrada"}
              </span>
            </CardTitle>
            <span className="text-xs text-[#737373]">Abrió {shift.openedBy?.name ?? "—"} · {fmtDateTime(shift.openedAt)}</span>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6 text-sm">
              <Field label="Apertura efectivo" value={money(Number(shift.openingCashBalance))} />
              <Field label="Apertura Yape" value={money(Number(shift.openingYapeBalance))} />
              <Field label="Por cobrar inicial" value={money(Number((shift as any).openingReceivableBalance ?? 0))} />
              <Field label="Esperado efectivo" value={money(Number(shift.expectedCashBalance))} />
              <Field label="Esperado Yape" value={money(Number(shift.expectedYapeBalance))} />
              <Field label="Por cobrar actual" value={money(Number((shift as any).expectedReceivableBalance ?? 0))} accent="#F59E0B" />
            </div>

            {isOpen ? (
              <div className="grid gap-4 lg:grid-cols-2">
                <CorrectOpeningForm
                  shiftId={shift.id}
                  cash={Number(shift.openingCashBalance)}
                  yape={Number(shift.openingYapeBalance)}
                  receivable={Number((shift as any).openingReceivableBalance ?? 0)}
                />
                <DeleteDayForm shiftId={shift.id} dateLabel={fmtDate(shift.date, "dd/MM/yyyy")} movementCount={movements.length} />
              </div>
            ) : (
              <p className="text-sm text-[#A3A3A3]">
                Esta caja ya cerró. Para corregir algo de ese día registra un <span className="text-[#F5F5F5]">ajuste auditado</span> abajo: mueve el saldo sin reescribir el cierre.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      <Card className="border-white/10 bg-white/[0.035] backdrop-blur-2xl">
        <CardHeader><CardTitle className="text-base text-[#F5F5F5]">Ajuste auditado</CardTitle></CardHeader>
        <CardContent>
          <p className="text-sm text-[#A3A3A3] mb-4">
            Suma o resta un monto a una cuenta con motivo. Es la vía correcta cuando el error es de un día ya cerrado
            o cuando el descuadre no corresponde a ningún movimiento puntual.
          </p>
          <AdjustmentForm />
        </CardContent>
      </Card>

      {shift && (
        <div className="rounded-lg border border-white/10 overflow-x-auto">
          <table className="w-full text-sm min-w-[1000px]">
            <thead className="bg-white/[0.035] backdrop-blur-2xl border-b border-white/5 text-left text-[#A3A3A3]">
              <tr>
                <th className="px-4 py-3 font-medium">Hora</th>
                <th className="px-4 py-3 font-medium">Tipo</th>
                <th className="px-4 py-3 font-medium">Cuenta</th>
                <th className="px-4 py-3 font-medium">Categoría</th>
                <th className="px-4 py-3 font-medium">Descripción</th>
                <th className="px-4 py-3 font-medium text-right">Monto</th>
                <th className="px-4 py-3 font-medium">Estado</th>
                <th className="px-4 py-3 font-medium">Usuario</th>
                <th className="px-4 py-3 font-medium"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {movements.map((m) => {
                const neg = ["EXPENSE", "WITHDRAWAL", "TRANSFER_OUT"].includes(m.type) || Number(m.amount) < 0
                const canCorrect = isOpen && m.status === "VALID" && !["OPENING", "CLOSING", "TRANSFER_IN", "TRANSFER_OUT"].includes(m.type)
                const canVoid = isOpen && m.status === "VALID" && !["OPENING", "CLOSING"].includes(m.type)
                return (
                  <tr key={m.id} className="hover:bg-white/[0.02] align-top">
                    <td className="px-4 py-3 text-[#F5F5F5] whitespace-nowrap">{m.time}</td>
                    <td className="px-4 py-3"><span className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium bg-white/5 text-[#F5F5F5]">{TYPE_LABELS[m.type] || m.type}</span></td>
                    <td className="px-4 py-3 text-[#A3A3A3]">{m.account.name}</td>
                    <td className="px-4 py-3 text-[#A3A3A3]">{m.category}</td>
                    <td className="px-4 py-3 text-[#A3A3A3] max-w-[280px]">
                      <span className="block truncate" title={m.description || ""}>{m.description || "—"}</span>
                    </td>
                    <td className={`px-4 py-3 text-right font-medium tabular-nums ${neg ? "text-red-400" : "text-emerald-400"}`}>{neg ? "-" : "+"}{money(Math.abs(Number(m.amount)))}</td>
                    <td className="px-4 py-3">
                      <span className={`text-xs ${m.status === "VALID" ? "text-emerald-400" : m.status === "VOIDED" ? "text-[#0A84FF]" : "text-amber-400"}`}>
                        {m.status === "VALID" ? "Válido" : m.status === "VOIDED" ? "Anulado" : "Corregido"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[#A3A3A3]">{m.createdBy.name}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        {canCorrect && (
                          <CorrectMovementButton
                            id={m.id}
                            label={TYPE_LABELS[m.type] || m.type}
                            amount={Number(m.amount)}
                            category={m.category}
                            description={m.description || ""}
                          />
                        )}
                        {canVoid && <VoidButton id={m.id} />}
                      </div>
                    </td>
                  </tr>
                )
              })}
              {movements.length === 0 && <tr><td colSpan={9} className="px-4 py-10 text-center text-[#A3A3A3]">Sin movimientos en esta caja.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function Field({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div className="rounded-md bg-white/[0.04] p-3">
      <p className="text-[11px] uppercase tracking-[0.12em] text-[#737373]">{label}</p>
      <p className="font-semibold mt-1 tabular-nums" style={{ color: accent || "#F5F5F5" }}>{value}</p>
    </div>
  )
}
