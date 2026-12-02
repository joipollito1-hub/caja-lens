"use client"

import { useFormState, useFormStatus } from "react-dom"
import { openShift } from "../actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { businessDateStr } from "@/lib/format"

function Submit() {
  const { pending } = useFormStatus()
  return <Button type="submit" variant="magenta" disabled={pending}>{pending ? "Abriendo..." : "Abrir caja"}</Button>
}

export default function OpenShiftForm({ defaultCash = 0, defaultYape = 0, defaultReceivable = 0 }: { defaultCash?: number; defaultYape?: number; defaultReceivable?: number }) {
  const [state, action] = useFormState(openShift, null)
  const today = businessDateStr()
  return (
    <form action={action} className="space-y-4 max-w-lg">
      {state?.error && <div className="rounded-md border border-[#0A84FF]/30 bg-[#0A84FF]/10 p-3 text-sm text-[#0A84FF]">{state.error}</div>}
      {state?.ok && <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-400">Caja abierta.</div>}
      <input type="hidden" name="date" value={today} />
      <div>
        <Label>Saldo inicial en efectivo (S/)</Label>
        <Input name="openingCashBalance" type="number" step="0.01" min="0" defaultValue={defaultCash.toFixed(2)} className="mt-1" />
        <p className="text-xs text-[#A3A3A3] mt-1">Cuenta lo que hay físicamente en cajón.</p>
      </div>
      <div>
        <Label>Saldo inicial en Yape (S/)</Label>
        <Input name="openingYapeBalance" type="number" step="0.01" min="0" defaultValue={defaultYape.toFixed(2)} className="mt-1" />
        <p className="text-xs text-[#A3A3A3] mt-1">Saldo real en Yape al iniciar el día.</p>
      </div>
      <div>
        <Label>Por cobrar / fiado inicial (S/)</Label>
        <Input name="openingReceivableBalance" type="number" step="0.01" min="0" defaultValue={defaultReceivable.toFixed(2)} className="mt-1" />
        <p className="text-xs text-[#A3A3A3] mt-1">Deuda pendiente que arrastra. No es plata disponible.</p>
      </div>
      <div>
        <Label>Observación (opcional)</Label>
        <Textarea name="notes" rows={2} placeholder="Nota de apertura..." className="mt-1" />
      </div>
      <Submit />
    </form>
  )
}
