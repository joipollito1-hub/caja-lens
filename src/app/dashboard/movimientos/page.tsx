import { db } from "@/lib/db"
import { money, fmtDate, fmtDateTime } from "@/lib/format"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import VoidButton from "./void-button"

export const dynamic = "force-dynamic"

const TYPE_LABELS: Record<string, string> = {
  INCOME: "Ingreso", EXPENSE: "Gasto", WITHDRAWAL: "Retiro personal", TRANSFER_IN: "Transferencia entrante",
  TRANSFER_OUT: "Transferencia saliente", ADJUSTMENT: "Ajuste", OPENING: "Apertura", CLOSING: "Cierre",
  CREDIT_SALE: "Fiado", CREDIT_COLLECTION: "Cobro fiado",
}

export default async function MovimientosPage({ searchParams }: { searchParams: { q?: string; type?: string } }) {
  const q = searchParams.q?.trim() || ""
  const type = searchParams.type || ""
  const where: any = {}
  if (type) where.type = type
  if (q) where.description = { contains: q }

  const movements = await db.movement.findMany({
    where,
    include: { account: true, createdBy: true },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: 100,
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F5F5F5]">Movimientos</h1>
          <p className="text-[#A3A3A3] text-sm">Historial completo. Anular requiere motivo y deja auditoría.</p>
        </div>
        <div className="flex gap-2">
          <a href="/api/export/movimientos" className="inline-flex items-center rounded-md border border-white/10 px-3 py-2 text-sm text-[#F5F5F5] hover:bg-white/5">Exportar CSV</a>
        </div>
      </div>

      <Card className="border-white/10 bg-white/[0.035] backdrop-blur-2xl">
        <CardContent className="p-4">
          <form className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6B7280] text-sm">⌕</span>
              <input name="q" defaultValue={q} placeholder="Buscar por descripción..." className="h-10 w-full rounded-md border border-white/10 bg-black/20 pl-9 pr-3 text-sm outline-none focus:border-[#0A84FF]/50 focus:ring-2 focus:ring-[#0A84FF]/15 transition" />
            </div>
            <select name="type" defaultValue={type} className="h-10 rounded-md border border-white/10 bg-black/20 px-3 text-sm sm:w-56 outline-none focus:border-[#0A84FF]/50 focus:ring-2 focus:ring-[#0A84FF]/15 transition">
              <option value="">Todos los tipos</option>
              {Object.entries(TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <button className="h-10 px-5 rounded-md bg-[#0A84FF] hover:bg-[#ff1ac3] text-white text-sm font-medium transition shadow-[0_0_14px_rgba(255,0,184,0.25)]">Filtrar</button>
          </form>
        </CardContent>
      </Card>

      <div className="rounded-lg border border-white/10 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-white/[0.035] backdrop-blur-2xl border-b border-white/5">
            <tr className="text-left text-[#A3A3A3]">
              <th className="px-4 py-3 font-medium">Fecha</th>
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
              return (
                <tr key={m.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3 text-[#F5F5F5] whitespace-nowrap">{fmtDate(m.date)} {m.time}</td>
                  <td className="px-4 py-3"><span className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium bg-white/5 text-[#F5F5F5]">{TYPE_LABELS[m.type] || m.type}</span></td>
                  <td className="px-4 py-3 text-[#A3A3A3]">{m.account.name}</td>
                  <td className="px-4 py-3 text-[#A3A3A3]">{m.category}</td>
                  <td className="px-4 py-3 text-[#A3A3A3] max-w-[240px] truncate">{m.description || "—"}</td>
                  <td className={`px-4 py-3 text-right font-medium ${neg ? "text-red-400" : "text-emerald-400"}`}>{neg ? "-" : "+"}{money(Math.abs(Number(m.amount)))}</td>
                  <td className="px-4 py-3"><span className={`text-xs ${m.status === "VALID" ? "text-emerald-400" : m.status === "VOIDED" ? "text-[#0A84FF]" : "text-amber-400"}`}>{m.status === "VALID" ? "Válido" : m.status === "VOIDED" ? "Anulado" : "Ajustado"}</span></td>
                  <td className="px-4 py-3 text-[#A3A3A3]">{m.createdBy.name}</td>
                  <td className="px-4 py-3">{m.status === "VALID" && !["OPENING", "CLOSING"].includes(m.type) && <VoidButton id={m.id} />}</td>
                </tr>
              )
            })}
            {movements.length === 0 && <tr><td colSpan={9} className="px-4 py-10 text-center text-[#A3A3A3]">No hay movimientos con esos filtros.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
