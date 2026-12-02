"use client"

import { useFormState, useFormStatus } from "react-dom"
import { createSaleSummary } from "../actions"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { businessDateStr, money } from "@/lib/format"
import { CashCounter } from "@/components/cash-counter"
import { useState } from "react"

function Submit({ disabled }: { disabled?: boolean }) {
  const { pending } = useFormStatus()
  return <Button type="submit" variant="magenta" className="w-full" disabled={pending || disabled}>{pending ? "Guardando..." : "Guardar ventas"}</Button>
}

type Props = { openingCash: number; openingYape: number; openingReceivable: number; currentCash: number; currentYape: number; currentReceivable: number; defaultPosTotal?: number; defaultCashNow?: number; defaultYapeNow?: number; defaultRecNow?: number; savedAt?: string }

export default function VentasForm({ openingCash, openingYape, openingReceivable, currentCash, currentYape, currentReceivable, defaultPosTotal, defaultCashNow, defaultYapeNow, defaultRecNow, savedAt }: Props) {
  const [state, action] = useFormState(createSaleSummary, null)
  const [posTotal, setPosTotal] = useState<number | "">(defaultPosTotal ?? "")
  const [cashNow, setCashNow] = useState<number | "">(defaultCashNow ?? "")
  const [yapeNow, setYapeNow] = useState<number | "">(defaultYapeNow ?? "")
  const [recNow, setRecNow] = useState<number | "">(defaultRecNow ?? "")

  const cashNowN = cashNow === "" ? currentCash : Number(cashNow)
  const yapeNowN = yapeNow === "" ? currentYape : Number(yapeNow)
  const recNowN = recNow === "" ? currentReceivable : Number(recNow)
  const cash = Number((cashNowN - currentCash).toFixed(2))
  const yapeSale = Number((yapeNowN - currentYape).toFixed(2))
  const creditSale = Number((recNowN - currentReceivable).toFixed(2))
  const calcTotal = Number((cash + yapeSale + creditSale).toFixed(2))
  const posN = Number(posTotal || 0)
  const diffVsPos = Number((calcTotal - posN).toFixed(2))
  const anyNeg = cash < 0 || yapeSale < 0 || creditSale < 0

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#F5F5F5]">Ventas del día</h1>
        <p className="text-[#A3A3A3] text-sm">Pon los totales que ves ahora en caja, Yape y por cobrar. La app resta la base y calcula lo vendido. Compara con el POS.</p>
        {savedAt && <p className="text-xs text-emerald-400 mt-1">Datos guardados hoy cargados para revisión. Si corriges, guarda de nuevo.</p>}
      </div>

      <div className="grid gap-5 xl:grid-cols-12 items-start">
        <div className="xl:col-span-7 space-y-5">
          <CashCounter
            applyLabel="Pasar a Efectivo total ahora"
            onApply={(total) => setCashNow(total)}
          />

          <Card className="border-white/10 bg-white/[0.035] backdrop-blur-2xl">
        <CardHeader><CardTitle className="text-base text-[#F5F5F5]">Cuadre de ventas</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {state?.error && <div className="rounded-md border border-[#0A84FF]/30 bg-[#0A84FF]/10 p-3 text-sm text-[#0A84FF]">{state.error}</div>}
          {state?.ok && <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-400">Ventas registradas.</div>}
          {anyNeg && (
            <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-400 space-y-1">
              <p className="font-medium">Los totales de ahora son menores que la base. Eso no es una venta: es plata que salió de caja.</p>
              {cash < 0 && <p className="text-xs">• Efectivo: contaste {money(cashNowN)} y la base es {money(currentCash)} (faltan {money(Math.abs(cash))}). Regístralo como gasto o retiro.</p>}
              {yapeSale < 0 && <p className="text-xs">• Yape: contaste {money(yapeNowN)} y la base es {money(currentYape)} (faltan {money(Math.abs(yapeSale))}).</p>}
              {creditSale < 0 && <p className="text-xs">• Por cobrar: pusiste {money(recNowN)} y la base es {money(currentReceivable)} (faltan {money(Math.abs(creditSale))}).</p>}
            </div>
          )}
          <form action={action} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="date" value={businessDateStr()} />
            <input type="hidden" name="cashSales" value={Math.max(0, cash).toFixed(2)} />
            <input type="hidden" name="yapeSales" value={Math.max(0, yapeSale).toFixed(2)} />
            <input type="hidden" name="otherSales" value="0" />
            <input type="hidden" name="creditSales" value={Math.max(0, creditSale).toFixed(2)} />
            <input type="hidden" name="totalSales" value={calcTotal.toFixed(2)} />
            <input type="hidden" name="posTotal" value={posN.toFixed(2)} />

            <div><Label>Total vendido hoy en POS (S/) — referencia</Label><Input name="totalSales_visible" type="number" step="0.01" min="0" value={posTotal} onChange={(e) => setPosTotal(e.target.value === "" ? "" : Number(e.target.value))} placeholder="0.00" /><p className="text-[11px] text-[#A3A3A3] mt-1">Solo para comparar. Si no coincide, se guarda lo calculado.</p></div>
            <div><Label>Efectivo total ahora (S/)</Label><Input type="number" step="0.01" min="0" value={cashNow} onChange={(e) => setCashNow(e.target.value === "" ? "" : Number(e.target.value))} placeholder="0.00" /><p className="text-[11px] text-[#A3A3A3] mt-1">Cuenta lo que hay en caja ahora. La app resta la base.</p></div>
            <div><Label>Yape total ahora (S/)</Label><Input type="number" step="0.01" min="0" value={yapeNow} onChange={(e) => setYapeNow(e.target.value === "" ? "" : Number(e.target.value))} placeholder="0.00" /><p className="text-[11px] text-[#A3A3A3] mt-1">Pon el saldo total actual de Yape. La app resta la base.</p></div>
            <div><Label>Por cobrar total ahora (S/)</Label><Input type="number" step="0.01" min="0" value={recNow} onChange={(e) => setRecNow(e.target.value === "" ? "" : Number(e.target.value))} placeholder="0.00" /><p className="text-[11px] text-[#A3A3A3] mt-1">Pon el total de fiado pendiente. La app resta la base.</p></div>

            <div className="sm:col-span-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-5 text-sm">
              <Preview label="Venta efectivo (calc.)" value={money(cash)} />
              <Preview label="Venta Yape (calc.)" value={money(yapeSale)} />
              <Preview label="Fiado nuevo (calc.)" value={money(creditSale)} accent="#F59E0B" />
              <Preview label="Total vendido (calc.)" value={money(calcTotal)} accent={posN > 0 && diffVsPos !== 0 ? "#F59E0B" : "#10B981"} />
              <Preview label={posN > 0 ? "Dif. vs POS" : "POS sin llenar"} value={posN > 0 ? money(diffVsPos) : "—"} accent={posN > 0 && diffVsPos !== 0 ? "#F59E0B" : "#10B981"} />
            </div>

            {posN > 0 && diffVsPos !== 0 && (
              <p className="sm:col-span-2 text-xs text-amber-400">El POS dice {money(posN)} y lo calculado es {money(calcTotal)}. Se guardará lo calculado; la diferencia queda anotada.</p>
            )}

            <div className="sm:col-span-2 rounded-md bg-white/5 p-3 text-sm space-y-1">
              <p className="text-[#A3A3A3] text-xs font-medium">Resumen claro (base + lo de hoy)</p>
              <p className="text-[#F5F5F5]">Efectivo: <span className="text-[#A3A3A3]">{money(currentCash)} base</span> + <span className="text-emerald-400">{money(cash)} venta</span> = <span className="font-semibold">{money(currentCash + cash)}</span></p>
              <p className="text-[#F5F5F5]">Yape: <span className="text-[#A3A3A3]">{money(currentYape)} base</span> + <span className="text-emerald-400">{money(Math.max(0, yapeSale))} venta</span> = <span className="font-semibold">{money(currentYape + Math.max(0, yapeSale))}</span></p>
              <p className="text-[#F5F5F5]">Por cobrar: <span className="text-[#A3A3A3]">{money(currentReceivable)} base</span> + <span className="text-amber-400">{money(Math.max(0, creditSale))} fiado</span> = <span className="font-semibold">{money(currentReceivable + Math.max(0, creditSale))}</span></p>
            </div>

            <div className="sm:col-span-2"><Submit disabled={anyNeg} /></div>
          </form>

          <div className="text-xs text-[#A3A3A3] space-y-1">
            <p><span className="text-[#0A84FF]">■</span> Efectivo/Yape/Por cobrar: pon el total actual que ves. La app resta la base y calcula la venta.</p>
            <p><span className="text-[#0A84FF]">■</span> Total POS: pon lo que te da el punto de venta para comparar. Si no coincide, se guarda lo calculado.</p>
            <p><span className="text-[#0A84FF]">■</span> Si registraste gastos antes, la base ya los descontó. Para evitar distorsión, registra gastos <strong>después</strong> de guardar las ventas.</p>
          </div>
        </CardContent>
      </Card>
        </div>

        <div className="xl:col-span-5 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="wallet-smoke wallet-smoke-green wallet-card-hover relative overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-emerald-500/20 via-[#16181D] to-[#0B0C10] p-4 shadow-xl">
              <span className="relative z-10 text-[10px] uppercase tracking-wider text-[#30D158] font-medium block">Efectivo base</span>
              <span className="relative z-10 text-xl font-semibold text-white tabular-nums mt-1 block">{money(currentCash)}</span>
              <span className="relative z-10 text-[10px] text-[#71717A] mt-1 block">Antes de ventas del día</span>
            </div>
            <div className="wallet-smoke wallet-card-hover relative overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-[#0A84FF]/25 via-[#151824] to-[#0B0C10] p-4 shadow-xl">
              <span className="relative z-10 text-[10px] uppercase tracking-wider text-[#0A84FF] font-medium block">Yape base</span>
              <span className="relative z-10 text-xl font-semibold text-white tabular-nums mt-1 block">{money(currentYape)}</span>
              <span className="relative z-10 text-[10px] text-[#71717A] mt-1 block">Antes de ventas del día</span>
            </div>
            <div className="wallet-smoke wallet-smoke-amber wallet-card-hover relative overflow-hidden rounded-2xl border border-amber-400/20 bg-gradient-to-br from-amber-500/20 via-[#1B1610] to-[#0B0907] p-4 shadow-xl">
              <span className="relative z-10 text-[10px] uppercase tracking-wider text-[#FF9F0A] font-medium block">Por cobrar base</span>
              <span className="relative z-10 text-xl font-semibold text-[#FF9F0A] tabular-nums mt-1 block">{money(currentReceivable)}</span>
              <span className="relative z-10 text-[10px] text-[#71717A] mt-1 block">Fiado pendiente</span>
            </div>
            <Card className="p-4 flex flex-col justify-between">
              <span className="text-[10px] uppercase tracking-wider text-[#A1A1AA] font-medium block">Apertura del turno</span>
              <span className="text-xs font-semibold text-white tabular-nums mt-1 block">{money(openingCash)} / {money(openingYape)} / {money(openingReceivable)}</span>
              <span className="text-[10px] text-[#71717A] mt-1 block">Efectivo / Yape / Fiado</span>
            </Card>
          </div>
        </div>
      </div>
    </div>
  )
}

function Mini({ title, value, sub }: { title: string; value: string; sub?: string }) {
  return <Card className="border-white/10 bg-white/[0.035] backdrop-blur-2xl"><CardContent className="p-4"><p className="text-xs text-[#A3A3A3]">{title}</p><p className="text-sm font-bold mt-1 text-[#F5F5F5] break-words">{value}</p>{sub && <p className="text-[11px] text-[#737373] mt-1">{sub}</p>}</CardContent></Card>
}
function Preview({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return <div className="rounded-md bg-white/5 p-3"><p className="text-[#A3A3A3] text-xs">{label}</p><p className="font-semibold mt-1" style={{ color: accent || "#F5F5F5" }}>{value}</p></div>
}
