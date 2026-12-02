"use client"

import { useState, useEffect } from "react"
import { useFormState, useFormStatus } from "react-dom"
import { Wallet } from "lucide-react"
import { addCashInjection } from "@/app/dashboard/actions"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

function SubmitBtn() {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" variant="magenta" className="w-full" disabled={pending}>
      {pending ? "Agregando..." : "Confirmar ingreso a caja"}
    </Button>
  )
}

export function AddCashDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [state, action] = useFormState(addCashInjection, null)
  const [amount, setAmount] = useState("")
  const [accountType, setAccountType] = useState<"CASH" | "YAPE">("CASH")
  const [note, setNote] = useState("")

  useEffect(() => {
    if (state?.ok) {
      setAmount("")
      setNote("")
      const t = setTimeout(() => onOpenChange(false), 700)
      return () => clearTimeout(t)
    }
  }, [state, onOpenChange])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-white/10 bg-white/[0.035] backdrop-blur-2xl text-[#F5F5F5] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Wallet className="h-4 w-4 text-[#0A84FF]" /> Agregar dinero a caja
          </DialogTitle>
          <p className="text-xs text-[#A3A3A3]">
            Suma efectivo o Yape disponible (ej. para dar vuelto o reponer caja) sin contarlo como venta.
          </p>
        </DialogHeader>

        {state?.error && (
          <div className="rounded-md border border-[#0A84FF]/30 bg-[#0A84FF]/10 p-3 text-xs text-[#0A84FF]">
            {state.error}
          </div>
        )}
        {state?.ok && (
          <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-400">
            Dinero agregado a caja correctamente.
          </div>
        )}

        <form action={action} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {(["CASH", "YAPE"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setAccountType(t)}
                className={`h-9 rounded-lg border text-xs font-medium transition ${
                  accountType === t
                    ? "border-[#0A84FF]/60 bg-[#0A84FF]/15 text-[#F5F5F5]"
                    : "border-white/10 bg-white/[0.02] text-[#A3A3A3] hover:text-[#F5F5F5]"
                }`}
              >
                {t === "CASH" ? "Efectivo (Caja)" : "Yape (Billetera)"}
              </button>
            ))}
          </div>
          <input type="hidden" name="accountType" value={accountType} />

          <div>
            <Label>Monto a agregar (S/)</Label>
            <Input
              name="amount"
              type="number"
              step="0.01"
              min="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Ej: 100.00"
            />
            <div className="flex gap-1.5 mt-2">
              {[50, 100, 200, 500].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAmount(String(preset))}
                  className="px-2.5 py-1 rounded-md border border-white/10 bg-white/[0.03] text-[11px] text-[#D4D4D8] hover:border-[#0A84FF]/40"
                >
                  +S/ {preset}
                </button>
              ))}
            </div>
          </div>

          <div>
            <Label>Motivo (opcional)</Label>
            <Input
              name="note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ej: Reposición de efectivo para vuelto"
              maxLength={140}
            />
          </div>

          <SubmitBtn />
        </form>
      </DialogContent>
    </Dialog>
  )
}
