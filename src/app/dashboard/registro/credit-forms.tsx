"use client"

import { useFormState, useFormStatus } from "react-dom"
import { createCreditSale, createCreditCollection } from "../actions"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { businessDateStr } from "@/lib/format"

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus()
  return <Button type="submit" variant="magenta" disabled={pending} className="w-full">{pending ? "Guardando..." : label}</Button>
}

export function CreditSaleForm() {
  const [state, action] = useFormState(createCreditSale, null)
  const today = businessDateStr()
  return (
    <Card className="border-amber-500/20 bg-white/[0.035] backdrop-blur-2xl">
      <CardHeader><CardTitle className="text-base text-amber-400">Registrar fiado</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        {state?.error && <div className="rounded-md border border-[#0A84FF]/30 bg-[#0A84FF]/10 p-3 text-sm text-[#0A84FF]">{state.error}</div>}
        {state?.ok && <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-400">Fiado registrado.</div>}
        <form action={action} className="space-y-3">
          <input type="hidden" name="date" value={today} />
          <div><Label>Monto fiado (S/)</Label><Input name="amount" type="number" step="0.01" min="0.01" required className="mt-1" /></div>
          <div><Label>Detalle / cliente</Label><Input name="description" placeholder="Ej: Ana - fiado" className="mt-1" /></div>
          <Submit label="Registrar fiado" />
        </form>
        <p className="text-xs text-[#A3A3A3]">No entra a efectivo/Yape. Sube “Por cobrar”.</p>
      </CardContent>
    </Card>
  )
}

export function CreditCollectionForm() {
  const [state, action] = useFormState(createCreditCollection, null)
  const today = businessDateStr()
  return (
    <Card className="border-emerald-500/20 bg-white/[0.035] backdrop-blur-2xl">
      <CardHeader><CardTitle className="text-base text-emerald-400">Cobrar fiado</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        {state?.error && <div className="rounded-md border border-[#0A84FF]/30 bg-[#0A84FF]/10 p-3 text-sm text-[#0A84FF]">{state.error}</div>}
        {state?.ok && <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-400">Cobro registrado.</div>}
        <form action={action} className="space-y-3">
          <input type="hidden" name="date" value={today} />
          <div><Label>Monto cobrado (S/)</Label><Input name="amount" type="number" step="0.01" min="0.01" required className="mt-1" /></div>
          <div><Label>Entra a</Label>
            <select name="accountId" defaultValue="cash" className="flex h-10 w-full rounded-md border border-white/10 bg-[#111] px-3 text-sm mt-1">
              <option value="cash">Efectivo</option>
              <option value="yape">Yape</option>
            </select>
          </div>
          <div><Label>Detalle / cliente</Label><Input name="description" placeholder="Ej: Ana pagó fiado" className="mt-1" /></div>
          <Submit label="Registrar cobro" />
        </form>
        <p className="text-xs text-[#A3A3A3]">Entra a caja/Yape y baja “Por cobrar”.</p>
      </CardContent>
    </Card>
  )
}
