"use client"

import { useFormState, useFormStatus } from "react-dom"
import { voidMovement } from "../actions"
import { useState } from "react"

function Submit() {
  const { pending } = useFormStatus()
  return <button type="submit" disabled={pending} className="px-3 py-1.5 rounded bg-[#0A84FF] text-white text-xs disabled:opacity-50">{pending ? "..." : "Anular"}</button>
}

export default function VoidButton({ id }: { id: string }) {
  const [open, setOpen] = useState(false)
  const [state, action] = useFormState(voidMovement, null)
  if (state?.ok && open) setOpen(false)
  return (
    <>
      <button onClick={() => setOpen(true)} className="text-xs text-[#A3A3A3] hover:text-[#0A84FF]">Anular</button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-lg border border-white/10 bg-white/[0.035] backdrop-blur-2xl p-5 space-y-3">
            <h3 className="font-semibold text-[#F5F5F5]">Anular movimiento</h3>
            <p className="text-xs text-[#A3A3A3]">No se borra: queda anulado con auditoría.</p>
            {state?.error && <p className="text-xs text-[#0A84FF]">{state.error}</p>}
            <form action={action} className="space-y-3">
              <input type="hidden" name="id" value={id} />
              <input name="motive" required placeholder="Motivo de anulación" className="flex h-10 w-full rounded-md border border-white/10 bg-[#111] px-3 text-sm" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setOpen(false)} className="px-3 py-1.5 rounded border border-white/10 text-xs text-[#F5F5F5]">Cancelar</button>
                <Submit />
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
