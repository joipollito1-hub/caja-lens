"use client"

import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { Menu, Plus, Minus, Square, X, Camera, LogOut, Wallet } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { UserAvatar } from "@/components/user-avatar"
import { ProfileDialog } from "@/components/profile-dialog"
import { AddCashDialog } from "@/components/add-cash-dialog"
import { cn } from "@/lib/utils"
import { fmtDate } from "@/lib/format"
import type { SessionUser } from "@/lib/auth"

const periods = [
  { value: "day", label: "Día" },
  { value: "month", label: "Mes" },
  { value: "year", label: "Año" },
]

export function Topbar({ user }: { user: SessionUser }) {
  const pathname = usePathname()
  const router = useRouter()
  const searchParams = useSearchParams()
  const [period, setPeriod] = useState(searchParams.get("period") || "day")
  const [profileOpen, setProfileOpen] = useState(false)
  const [addCashOpen, setAddCashOpen] = useState(false)
  const currentDate = fmtDate(new Date(), "dd/MM/yyyy")
  const isElectron = typeof window !== "undefined" && !!(window as any).cajaLens

  return (
    <>
      <header className="app-drag sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-white/[0.07] bg-[#09090B]/85 backdrop-blur-xl px-4 md:px-6">
        <div className="flex items-center gap-3 app-no-drag">
          <button className="rounded-md p-1.5 text-[#71717A] hover:bg-white/[0.04] hover:text-[#F5F5F7] md:hidden" aria-label="Abrir menú">
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-[13px] text-[#A1A1AA]">{currentDate}</span>
        </div>

        <div className="hidden md:flex items-center gap-3 app-no-drag">
          <div className="flex items-center rounded-md border border-white/[0.08] bg-white/[0.02] p-0.5">
            {periods.map((p) => (
              <button key={p.value} onClick={() => { setPeriod(p.value); const params = new URLSearchParams(searchParams.toString()); params.set("period", p.value); router.push(`${pathname}?${params.toString()}`) }}
                className={cn("px-3 py-1.5 text-xs font-medium rounded-[4px] transition-colors", period === p.value ? "bg-white/[0.08] text-[#F5F5F7]" : "text-[#71717A] hover:text-[#A1A1AA]")}>
                {p.label}
              </button>
            ))}
          </div>
          <Button variant="outline" size="sm" className="h-8 text-xs border-white/10 bg-white/[0.03] hover:bg-white/[0.08]" onClick={() => setAddCashOpen(true)}>
            <Wallet className="h-3.5 w-3.5 mr-1.5 text-[#0A84FF]" /> Agregar dinero
          </Button>
          <Button variant="magenta" size="sm" className="h-8 text-xs" onClick={() => router.push("/dashboard/registro")}>
            <Plus className="h-3.5 w-3.5 mr-1.5" /> Registrar movimiento
          </Button>
        </div>

        <div className="flex items-center gap-1 app-no-drag">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="rounded-full outline-none ring-offset-[#050505] focus-visible:ring-2 focus-visible:ring-[#0A84FF]/40">
                <UserAvatar name={user.name} avatarUrl={user.avatarUrl} className="w-8 h-8 text-[11px]" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={8} className="w-56 rounded-2xl border border-white/10 bg-[#0E0E12]/95 backdrop-blur-xl p-1.5 shadow-2xl">
              <div className="flex items-center gap-3 px-2.5 py-2.5">
                <UserAvatar name={user.name} avatarUrl={user.avatarUrl} className="w-9 h-9 text-xs" />
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-[#F5F5F7] truncate">{user.name}</p>
                  <p className="text-[11px] text-[#A1A1AA]">{user.role === "ADMIN" ? "Administrador" : "Operador"}</p>
                </div>
              </div>
              <DropdownMenuSeparator className="my-1 bg-white/[0.06]" />
              <DropdownMenuItem onClick={() => setProfileOpen(true)} className="rounded-xl px-2.5 py-2 text-[13px] text-[#E4E4E7] focus:bg-white/[0.06] cursor-pointer">
                <Camera className="h-4 w-4 mr-2.5 text-[#A1A1AA]" /> Cambiar foto de perfil
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => (window.location.href = "/api/auth/logout")} className="rounded-xl px-2.5 py-2 text-[13px] text-[#0A84FF] focus:bg-[#0A84FF]/10 focus:text-[#0A84FF] cursor-pointer">
                <LogOut className="h-4 w-4 mr-2.5" /> Cerrar sesión
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {isElectron && (
            <div className="flex items-center ml-2 border-l border-white/[0.06] pl-2">
              <button onClick={() => (window as any).cajaLens.minimize()} className="h-8 w-8 inline-flex items-center justify-center rounded-md text-[#71717A] hover:bg-white/[0.05] hover:text-[#F5F5F7]"><Minus className="h-4 w-4" /></button>
              <button onClick={() => (window as any).cajaLens.maximize()} className="h-8 w-8 inline-flex items-center justify-center rounded-md text-[#71717A] hover:bg-white/[0.05] hover:text-[#F5F5F7]"><Square className="h-3.5 w-3.5" /></button>
              <button onClick={() => (window as any).cajaLens.close()} className="h-8 w-8 inline-flex items-center justify-center rounded-md text-[#71717A] hover:bg-[#EF4444]/80 hover:text-white"><X className="h-4 w-4" /></button>
            </div>
          )}
        </div>
      </header>
      <ProfileDialog open={profileOpen} onOpenChange={setProfileOpen} user={user} />
      <AddCashDialog open={addCashOpen} onOpenChange={setAddCashOpen} />
    </>
  )
}
