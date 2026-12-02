"use client"

import { useFormState, useFormStatus } from "react-dom"
import { useEffect, useState } from "react"
import { correctMovement, correctOpening, createAdjustment, deleteDay } from "./actions"

const inputCls = "flex h-10 w-full rounded-md border border-white/10 bg-[#111] px-3 text-sm outline-none focus:border-[#0A84FF]/50"
const labelCls = "text-xs text-[#A3A3A3]"

function Submit({ text, pendingText, danger }: { text: string; pendingText: string; danger?: boolean }) {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      disabled={pending}
      className={`h-10 px-4 rounded-md text-sm font-medium text-white disabled:opacity-50 ${danger ? "bg-red-600 hover:bg-red-500" : "bg-[#0A84FF] hover:bg-[#ff1ac3]"}`}
    >
      {pending ? pendingText : text}
    </button>
  )
}

function Feedback({ state }: { state: any }) {
  if (state?.error) return <p className="text-xs text-[#0A84FF]">{state.error}</p>
  if (state?.ok) return <p className="text-xs text-emerald-400">{state.message || "Listo."}</p>
  return null
}

/* ---------------- Corregir un movimiento ---------------- */

export function CorrectMovementButton({ id, label, amount, category, description }: { id: string; label: string; amount: number; category: string; description: string }) {
  const [open, setOpen] = useState(false)
  const [state, action] = useFormState(correctMovement, null)

  useEffect(() => {
    if (state?.ok) setOpen(false)
  }, [state])

  return (
    <>
      <button onClick={() => setOpen(true)} className="text-xs text-[#A3A3A3] hover:text-[#0A84FF]">Corregir</button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-lg border border-white/10 bg-white/[0.035] backdrop-blur-2xl p-5 space-y-3">
            <h3 className="font-semibold text-[#F5F5F5]">Corregir {label.toLowerCase()}</h3>
            <p className="text-xs text-[#A3A3A3]">
              El original queda marcado como corregido y se crea el reemplazo. Ambos quedan en auditoría.
            </p>
            {state?.error && <p className="text-xs text-[#0A84FF]">{state.error}</p>}
            <form action={action} className="space-y-3">
              <input type="hidden" name="id" value={id} />
              <div>
                <label className={labelCls}>Monto correcto (S/)</label>
                <input name="amount" type="number" step="0.01" min="0.01" required defaultValue={Math.abs(amount)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Categoría</label>
                <input name="category" required defaultValue={category} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Descripción</label>
                <input name="description" defaultValue={description} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Motivo de la corrección (obligatorio)</label>
                <input name="motive" required placeholder="Ej: puse 350 en vez de 35" className={inputCls} />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button type="button" onClick={() => setOpen(false)} className="px-3 py-1.5 rounded border border-white/10 text-xs text-[#F5F5F5]">Cancelar</button>
                <Submit text="Guardar corrección" pendingText="Guardando..." />
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}

/* ---------------- Corregir apertura ---------------- */

export function CorrectOpeningForm({ shiftId, cash, yape, receivable }: { shiftId: string; cash: number; yape: number; receivable: number }) {
  const [state, action] = useFormState(correctOpening, null)

  return (
    <div className="rounded-lg border border-white/[0.08] bg-white/[0.02] p-4 space-y-3">
      <div>
        <p className="text-sm font-medium text-[#F5F5F5]">Corregir apertura</p>
        <p className="text-xs text-[#A3A3A3]">Si declaraste mal el saldo inicial. Recalcula el esperado y sincroniza las cuentas.</p>
      </div>
      <form action={action} className="space-y-3">
        <input type="hidden" name="shiftId" value={shiftId} />
        <div className="grid gap-3 sm:grid-cols-3">
          <div><label className={labelCls}>Efectivo inicial</label><input name="openingCashBalance" type="number" step="0.01" min="0" required defaultValue={cash} className={inputCls} /></div>
          <div><label className={labelCls}>Yape inicial</label><input name="openingYapeBalance" type="number" step="0.01" min="0" required defaultValue={yape} className={inputCls} /></div>
          <div><label className={labelCls}>Por cobrar inicial</label><input name="openingReceivableBalance" type="number" step="0.01" min="0" required defaultValue={receivable} className={inputCls} /></div>
        </div>
        <div><label className={labelCls}>Motivo (obligatorio)</label><input name="motive" required placeholder="Ej: la caja real de apertura era otra" className={inputCls} /></div>
        <Feedback state={state} />
        <div className="flex justify-end"><Submit text="Recalcular apertura" pendingText="Recalculando..." /></div>
      </form>
    </div>
  )
}

/* ---------------- Borrar el día ---------------- */

export function DeleteDayForm({ shiftId, dateLabel, movementCount }: { shiftId: string; dateLabel: string; movementCount: number }) {
  const [state, action] = useFormState(deleteDay, null)
  const [confirm, setConfirm] = useState("")

  return (
    <div className="rounded-lg border border-red-500/25 bg-red-500/[0.04] p-4 space-y-3">
      <div>
        <p className="text-sm font-medium text-[#F5F5F5]">Borrar el día completo</p>
        <p className="text-xs text-[#A3A3A3]">
          Elimina la caja del {dateLabel}, sus {movementCount} movimiento(s) y las ventas consolidadas. Los saldos vuelven a como estaban al abrir.
          Antes de borrar se guarda un snapshot completo en auditoría.
        </p>
      </div>
      <form action={action} className="space-y-3">
        <input type="hidden" name="shiftId" value={shiftId} />
        <div><label className={labelCls}>Motivo (obligatorio)</label><input name="motive" required placeholder="Ej: abrí la caja con datos de prueba" className={inputCls} /></div>
        <div>
          <label className={labelCls}>Escribe BORRAR para confirmar</label>
          <input name="confirm" required value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="BORRAR" className={inputCls} />
        </div>
        <Feedback state={state} />
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={confirm.trim().toUpperCase() !== "BORRAR"}
            className="h-10 px-4 rounded-md text-sm font-medium text-white bg-red-600 hover:bg-red-500 disabled:opacity-40"
          >
            Borrar día
          </button>
        </div>
      </form>
    </div>
  )
}

/* ---------------- Ajuste auditado ---------------- */

export function AdjustmentForm() {
  const [state, action] = useFormState(createAdjustment, null)

  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <div>
        <label className={labelCls}>Signo</label>
        <select name="direction" defaultValue="in" className={inputCls}>
          <option value="in">Sumar (+)</option>
          <option value="out">Restar (-)</option>
        </select>
      </div>
      <div>
        <label className={labelCls}>Cuenta</label>
        <select name="accountId" defaultValue="cash" className={inputCls}>
          <option value="cash">Efectivo</option>
          <option value="yape">Yape</option>
        </select>
      </div>
      <div><label className={labelCls}>Monto (S/)</label><input name="amount" type="number" step="0.01" min="0.01" required className={inputCls} /></div>
      <div><label className={labelCls}>Categoría</label><input name="category" defaultValue="Ajuste" className={inputCls} /></div>
      <div><label className={labelCls}>Motivo (obligatorio)</label><input name="motive" required placeholder="Ej: faltante del cierre de ayer" className={inputCls} /></div>
      <div className="sm:col-span-2 lg:col-span-5 space-y-2">
        <Feedback state={state} />
        <div className="flex justify-end"><Submit text="Aplicar ajuste" pendingText="Aplicando..." /></div>
      </div>
    </form>
  )
}
