"use client"

import { useFormState, useFormStatus } from "react-dom"
import { createMovement } from "../actions"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { businessDateStr } from "@/lib/format"

function Submit() {
  const { pending } = useFormStatus()
  return <Button type="submit" variant="magenta" className="w-full" disabled={pending}>{pending ? "Guardando..." : "Registrar salida"}</Button>
}

export default function GastosPage() {
  const [state, action] = useFormState(createMovement, null)
  const today = businessDateStr()
  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-[#F5F5F5]">Gastos y retiros</h1>
        <p className="text-[#A3A3A3] text-sm">Registra salidas con la regla correcta: retiro personal no es gasto operativo.</p>
      </div>
      <Card className="border-white/10 bg-white/[0.035] backdrop-blur-2xl">
        <CardContent className="p-4 text-sm text-[#A3A3A3] border-b border-white/5">
          <span className="text-[#F5F5F5] font-medium">Corte de caja:</span> si quieres sacar plata de la caja para ahorro/pago mensual, registra tipo <span className="text-[#F5F5F5]">Retiro personal</span> o <span className="text-[#F5F5F5]">Gasto del negocio</span> según corresponda, categoría <span className="text-[#0A84FF]">Corte de caja</span>.
        </CardContent>
        <CardHeader><CardTitle className="text-base text-[#F5F5F5]">Nueva salida</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {state?.error && <div className="rounded-md border border-[#0A84FF]/30 bg-[#0A84FF]/10 p-3 text-sm text-[#0A84FF]">{state.error}</div>}
          {state?.ok && <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-400">Salida registrada.</div>}
          <form action={action} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="date" value={today} />
            <div><Label>Tipo de salida</Label>
              <select name="type" className="flex h-10 w-full rounded-md border border-white/10 bg-[#111] px-3 text-sm">
                <option value="EXPENSE">Gasto del negocio</option>
                <option value="WITHDRAWAL">Retiro personal</option>
              </select>
            </div>
            <div><Label>Cuenta</Label>
              <select name="accountId" defaultValue="cash" className="flex h-10 w-full rounded-md border border-white/10 bg-[#111] px-3 text-sm">
                <option value="cash">Efectivo</option>
                <option value="yape">Yape</option>
              </select>
            </div>
            <div><Label>Método</Label>
              <select name="method" defaultValue="CASH" className="flex h-10 w-full rounded-md border border-white/10 bg-[#111] px-3 text-sm">
                <option value="CASH">Efectivo</option>
                <option value="YAPE">Yape</option>
                <option value="OTHER">Otro</option>
              </select>
            </div>
            <div><Label>Monto (S/)</Label><Input name="amount" type="number" step="0.01" min="0.01" required /></div>
            <div><Label>Categoría</Label>
              <select name="category" className="flex h-10 w-full rounded-md border border-white/10 bg-[#111] px-3 text-sm">
                {["Luz","Agua","Internet","Alquiler","Mercadería","Transporte","Alimentación","Uso personal","Corte de caja","Otros"].map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div><Label>Descripción</Label><Input name="description" placeholder="Detalle..." /></div>
            <div className="sm:col-span-2"><Submit /></div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
