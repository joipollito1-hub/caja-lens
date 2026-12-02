"use client"

import { useFormState, useFormStatus } from "react-dom"
import { closeShift } from "../actions"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { money } from "@/lib/format"
import { CashCounter } from "@/components/cash-counter"
import { useState } from "react"

function Submit() {
  const { pending } = useFormStatus()
  return <Button type="submit" variant="magenta" className="w-full" disabled={pending}>{pending ? "Cerrando caja..." : "Confirmar cierre de caja"}</Button>
}

function diffLabel(diff: number) {
  if (Math.abs(diff) < 0.005) return { text: "Coincide", color: "#10B981" }
  if (diff < 0) return { text: `Falta ${money(Math.abs(diff))}`, color: "#0A84FF" }
  return { text: `Sobra ${money(diff)}`, color: "#F59E0B" }
}

export default function CierreForm({ expectedCash, expectedYape, expectedReceivable = 0, hasShift, shiftDate }: { expectedCash: number; expectedYape: number; expectedReceivable?: number; hasShift: boolean; shiftDate: string }) {
  const [state, action] = useFormState(closeShift, null)
  const [cash, setCash] = useState<number | "">("")
  const [yape, setYape] = useState<number | "">("")
  const [rec, setRec] = useState<number | "">(Number(expectedReceivable.toFixed(2)))

  if (!hasShift) {
    return <Card className="border-white/10 bg-white/[0.035] backdrop-blur-2xl"><CardContent className="p-6 text-sm text-[#A3A3A3]">No hay caja abierta. Abre una caja en <span className="text-[#0A84FF]">Registro diario</span>.</CardContent></Card>
  }

  const cashN = cash === "" ? 0 : Number(cash)
  const yapeN = yape === "" ? 0 : Number(yape)
  const recN = rec === "" ? 0 : Number(rec)
  const dc = Number((cashN - expectedCash).toFixed(2))
  const dy = Number((yapeN - expectedYape).toFixed(2))
  const dr = Number((recN - expectedReceivable).toFixed(2))
  const lc = diffLabel(dc)
  const ly = diffLabel(dy)
  const lr = diffLabel(dr)
  const hasDiff = Math.abs(dc) >= 0.005 || Math.abs(dy) >= 0.005 || Math.abs(dr) >= 0.005

  return (
    <Card className="border-white/10 bg-white/[0.035] backdrop-blur-2xl">
      <CardHeader>
        <CardTitle className="text-base text-[#F5F5F5]">Cierre de caja - conteo real</CardTitle>
        <p className="text-xs text-[#A3A3A3]">Cuenta lo que hay físicamente y lo que aparece en Yape/por cobrar. La app compara con lo esperado.</p>
      </CardHeader>
      <CardContent className="space-y-4">
        {state?.error && <div className="rounded-md border border-[#0A84FF]/30 bg-[#0A84FF]/10 p-3 text-sm text-[#0A84FF]">{state.error}</div>}
        {state?.ok && (
          <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-400 space-y-1">
            <p className="font-medium">Caja cerrada correctamente.</p>
            <p>Efectivo: {diffLabel(Number(state.cashDiff || 0)).text} · Yape: {diffLabel(Number(state.yapeDiff || 0)).text} · Por cobrar: {diffLabel(Number(state.receivableDiff || 0)).text}</p>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-3 text-sm">
          <div className="rounded-md bg-white/5 p-3"><p className="text-[#A3A3A3] text-xs">Efectivo esperado (sistema)</p><p className="text-[#F5F5F5] font-semibold">{money(expectedCash)}</p></div>
          <div className="rounded-md bg-white/5 p-3"><p className="text-[#A3A3A3] text-xs">Yape esperado (sistema)</p><p className="text-[#F5F5F5] font-semibold">{money(expectedYape)}</p></div>
          <div className="rounded-md bg-white/5 p-3"><p className="text-[#A3A3A3] text-xs">Por cobrar esperado (sistema)</p><p className="text-amber-400 font-semibold">{money(expectedReceivable)}</p></div>
        </div>

        <CashCounter
          applyLabel="Pasar a Efectivo real contado"
          onApply={(total) => setCash(total)}
        />

        <form action={action} className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => {
          const msg = hasDiff
            ? `Hay diferencias:\nEfectivo: ${lc.text}\nYape: ${ly.text}\nPor cobrar: ${lr.text}\n\n¿Guardar cierre con estas diferencias?`
            : "Todo coincide. ¿Confirmas el cierre de caja?"
          if (!confirm(msg)) e.preventDefault()
        }}>
          <input type="hidden" name="date" value={shiftDate} />
          <div>
            <Label>Efectivo real contado (S/)</Label>
            <Input name="realCashBalance" type="number" step="0.01" required value={cash} onChange={(e) => setCash(e.target.value === "" ? "" : Number(e.target.value))} placeholder="0.00" />
            <p className="text-xs mt-1" style={{ color: lc.color }}>{lc.text}</p>
          </div>
          <div>
            <Label>Yape real contado (S/)</Label>
            <Input name="realYapeBalance" type="number" step="0.01" required value={yape} onChange={(e) => setYape(e.target.value === "" ? "" : Number(e.target.value))} placeholder="0.00" />
            <p className="text-xs mt-1" style={{ color: ly.color }}>{ly.text}</p>
          </div>
          <div>
            <Label>Por cobrar real (S/)</Label>
            <Input name="realReceivableBalance" type="number" step="0.01" value={rec} onChange={(e) => setRec(e.target.value === "" ? "" : Number(e.target.value))} placeholder="0.00" />
            <p className="text-xs mt-1" style={{ color: lr.color }}>{lr.text}</p>
          </div>
          <div>
            <Label>Observación del cierre</Label>
            <Textarea name="notes" rows={2} placeholder="Ej: faltaron S/ 30 en efectivo, revisar vuelto..." />
          </div>
          <div className="sm:col-span-2"><Submit /></div>
        </form>
      </CardContent>
    </Card>
  )
}
