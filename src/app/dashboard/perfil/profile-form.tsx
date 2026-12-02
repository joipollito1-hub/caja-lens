"use client"

import { useFormState, useFormStatus } from "react-dom"
import { updateProfile } from "../actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

function Submit() {
  const { pending } = useFormStatus()
  return <Button type="submit" variant="magenta" disabled={pending}>{pending ? "Guardando..." : "Guardar perfil"}</Button>
}

export default function ProfileForm({ user }: { user: any }) {
  const [state, action] = useFormState(updateProfile, null)
  return (
    <form action={action} className="space-y-4 max-w-2xl">
      {state?.error && <div className="rounded-md border border-[#0A84FF]/30 bg-[#0A84FF]/10 p-3 text-sm text-[#0A84FF]">{state.error}</div>}
      {state?.ok && <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-400">Perfil actualizado.</div>}
      <div>
        <Label>Nombre</Label>
        <Input name="name" defaultValue={user.name || ""} className="mt-1" required />
      </div>
      <div>
        <Label>Bio</Label>
        <Textarea name="bio" defaultValue={user.bio || ""} rows={3} placeholder="Algo sobre ti..." className="mt-1" />
      </div>
      <div>
        <Label>URL de avatar</Label>
        <Input name="avatarUrl" defaultValue={user.avatarUrl || ""} placeholder="https://..." className="mt-1" />
      </div>
      <div>
        <Label>URL de banner</Label>
        <Input name="bannerUrl" defaultValue={user.bannerUrl || ""} placeholder="https://..." className="mt-1" />
      </div>
      <Submit />
    </form>
  )
}
