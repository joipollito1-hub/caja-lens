"use client"

import { useFormState, useFormStatus } from "react-dom"
import { createTransfer } from "../actions"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ArrowRightLeft } from "lucide-react"
import { businessDateStr } from "@/lib/format"

function Submit() {
  const { pending } = useFormStatus()
  return <Button type="submit" variant="magenta" className="w-full" disabled={pending}>{pending ? "Transfiriendo..." : "Confirmar transferencia"}</Button>
}

export default function TransferenciasPage() {
  const [state, action] = useFormState(createTransfer, null)
  const today = businessDateStr()
  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-[#F5F5F5]">Transferencias</h1>
        <p className="text-[#A3A3A3] text-sm">Mover dinero entre cuentas no es ingreso ni gasto. Solo cambia dónde está.</p>
      </div>
      <Card className="border-[#0A84FF]/20 bg-white/[0.035] backdrop-blur-2xl">
        <CardHeader><CardTitle className="text-base text-[#F5F5F5] flex items-center gap-2"><ArrowRightLeft className="h-4 w-4 text-[#0A84FF]" /> Nueva transferencia</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {state?.error && <div className="rounded-md border border-[#0A84FF]/30 bg-[#0A84FF]/10 p-3 text-sm text-[#0A84FF]">{state.error}</div>}
          {state?.ok && <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-400">Transferencia registrada. Saldos actualizados.</div>}
          <form action={action} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="date" value={today} />
            <div><Label>Origen</Label>
              <select name="fromAccountId" defaultValue="cash" className="flex h-10 w-full rounded-md border border-white/10 bg-[#111] px-3 text-sm">
                <option value="cash">Efectivo</option>
                <option value="yape">Yape</option>
              </select>
            </div>
            <div><Label>Destino</Label>
              <select name="toAccountId" defaultValue="yape" className="flex h-10 w-full rounded-md border border-white/10 bg-[#111] px-3 text-sm">
                <option value="cash">Efectivo</option>
                <option value="yape">Yape</option>
              </select>
            </div>
            <div><Label>Monto (S/)</Label><Input name="amount" type="number" step="0.01" min="0.01" required /></div>
            <div><Label>Motivo</Label><Input name="reason" placeholder="Reintegro, carga Yape..." /></div>
            <div className="sm:col-span-2"><Submit /></div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
