"use client"

import { useFormState, useFormStatus } from "react-dom"
import { updateConfig, createUser, deleteUser } from "../actions"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

function Submit({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus()
  return <Button type="submit" variant="magenta" disabled={pending}>{pending ? "Guardando..." : children}</Button>
}

let _deleteState: any = null
function DeleteFeedback() {
  return null
}

function DeleteUserButton({ id }: { id: string }) {
  const [state, action] = useFormState(deleteUser, null)
  return (
    <form action={action} onSubmit={(e) => { if (!confirm("¿Eliminar este usuario?")) e.preventDefault() }} className="inline-flex flex-col items-end gap-1">
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="ghost" className="h-8 px-2 text-xs text-red-400 hover:text-red-300 hover:bg-red-500/10">Eliminar</Button>
      {state?.error && <span className="text-[11px] text-[#0A84FF]">{state.error}</span>}
      {state?.ok && <span className="text-[11px] text-emerald-400">{state.deactivated ? "Desactivado (con historial)" : "Eliminado"}</span>}
    </form>
  )
}

export default function ConfigForm({ cfg, users }: { cfg: Record<string, string>; users: any[] }) {
  const [cfgState, cfgAction] = useFormState(updateConfig, null)
  const [userState, userAction] = useFormState(createUser, null)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#F5F5F5]">Configuración</h1>
        <p className="text-[#A3A3A3] text-sm">Solo administradores. Cambios críticos quedan auditables por diseño operativo.</p>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="border-white/10 bg-white/[0.035] backdrop-blur-2xl">
          <CardHeader><CardTitle className="text-base text-[#F5F5F5]">Negocio</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {cfgState?.error && <p className="text-sm text-[#0A84FF]">{cfgState.error}</p>}
            {cfgState?.ok && <p className="text-sm text-emerald-400">Configuración guardada.</p>}
            <form action={cfgAction} className="space-y-3">
              <div><Label>Nombre del negocio</Label><Input name="business_name" defaultValue={cfg.business_name || "Mi Tienda"} /></div>
              <div><Label>Símbolo de moneda</Label><Input name="currency_symbol" defaultValue={cfg.currency_symbol || "S/"} /></div>
              <div><Label>Zona horaria</Label><Input name="timezone" defaultValue={cfg.timezone || "America/Lima"} /></div>
              <div><Label>Límite mínimo de efectivo</Label><Input name="min_cash_limit" type="number" step="0.01" defaultValue={cfg.min_cash_limit || "0"} /></div>
              <Submit>Guardar configuración</Submit>
            </form>
          </CardContent>
        </Card>

        <Card className="border-white/10 bg-white/[0.035] backdrop-blur-2xl">
          <CardHeader><CardTitle className="text-base text-[#F5F5F5]">Nuevo usuario</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {userState?.error && <p className="text-sm text-[#0A84FF]">{userState.error}</p>}
            {userState?.ok && <p className="text-sm text-emerald-400">Usuario creado.</p>}
            <form action={userAction} className="space-y-3">
              <div><Label>Nombre</Label><Input name="name" required /></div>
              <div><Label>Correo</Label><Input name="email" type="email" required /></div>
              <div><Label>Contraseña (mín. 8)</Label><Input name="password" type="password" minLength={8} required /></div>
              <div><Label>Rol</Label>
                <select name="role" className="flex h-10 w-full rounded-md border border-white/10 bg-[#111] px-3 text-sm">
                  <option value="OPERATOR">Operador</option>
                  <option value="ADMIN">Administrador</option>
                </select>
              </div>
              <Submit>Crear usuario</Submit>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card className="border-white/10 bg-white/[0.035] backdrop-blur-2xl">
        <CardHeader><CardTitle className="text-base text-[#F5F5F5]">Usuarios</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <DeleteFeedback />
          <table className="w-full text-sm">
            <thead className="text-left text-[#A3A3A3] border-b border-white/5"><tr><th className="py-2 pr-4 font-medium">Nombre</th><th className="py-2 pr-4 font-medium">Correo</th><th className="py-2 pr-4 font-medium">Rol</th><th className="py-2 pr-4 font-medium">Estado</th><th className="py-2 font-medium text-right">Acción</th></tr></thead>
            <tbody className="divide-y divide-white/5">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2 pr-4 text-[#F5F5F5]">{u.name}</td>
                  <td className="py-2 pr-4 text-[#A3A3A3]">{u.email}</td>
                  <td className="py-2 pr-4"><span className={`text-xs ${u.role === "ADMIN" ? "text-[#0A84FF]" : "text-[#A3A3A3]"}`}>{u.role === "ADMIN" ? "Administrador" : "Operador"}</span></td>
                  <td className="py-2 pr-4 text-[#A3A3A3]">{u.active ? "Activo" : "Inactivo"}</td>
                  <td className="py-2 text-right"><DeleteUserButton id={u.id} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
