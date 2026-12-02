"use client"

import { useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { LOGO_DATA_URI } from "@/lib/logo"
import type { SessionUser } from "@/lib/auth"
import { UserAvatar } from "@/components/user-avatar"
import { ProfileDialog } from "@/components/profile-dialog"
import {
  LayoutDashboard, List, ClipboardList, Minimize2, Maximize2,
  BarChart3, History, Settings, LogOut, Banknote, ArrowRightLeft, Lock, CalendarDays, Wrench, Wallet,
} from "lucide-react"

const navItems = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { name: "Mi Billetera", href: "/dashboard/billetera", icon: Wallet, adminOnly: true },
  { name: "Registro diario", href: "/dashboard/registro", icon: ClipboardList },
  { name: "Movimientos", href: "/dashboard/movimientos", icon: List },
  { name: "Correcciones", href: "/dashboard/correcciones", icon: Wrench, adminOnly: true },
  { name: "Ventas del día", href: "/dashboard/ventas", icon: Banknote },
  { name: "Gastos y retiros", href: "/dashboard/gastos", icon: Minimize2 },
  { name: "Transferencias", href: "/dashboard/transferencias", icon: ArrowRightLeft },
  { name: "Cierre de caja", href: "/dashboard/cierre", icon: Lock },
  { name: "Estadísticas", href: "/dashboard/estadisticas", icon: BarChart3 },
  { name: "Historial", href: "/dashboard/historial", icon: History },
  { name: "Resumen por día", href: "/dashboard/diario", icon: CalendarDays },
  { name: "Configuración", href: "/dashboard/configuracion", icon: Settings, adminOnly: true },
]

export function Sidebar({ collapsed, onToggle, user }: { collapsed: boolean; onToggle: () => void; user: SessionUser }) {
  const pathname = usePathname()
  const [profileOpen, setProfileOpen] = useState(false)
  const visible = navItems.filter((i) => !i.adminOnly || user.role === "ADMIN")

  return (
    <>
      <aside className={cn("hidden md:flex flex-col border-r border-white/[0.07] bg-[#0C0C0E]/95 transition-all duration-200", collapsed ? "w-[68px]" : "w-[240px]")}>
        <div className="flex items-center justify-between h-14 px-4 border-b border-white/[0.06]">
          <Link href="/dashboard" className="flex items-center gap-2.5 overflow-hidden">
            <img src={LOGO_DATA_URI} alt="Logo" className="w-8 h-8 shrink-0 rounded-lg object-cover" />
            {!collapsed && <span className="font-semibold text-[#F5F5F5] tracking-tight whitespace-nowrap text-[13px]">Caja Lens</span>}
          </Link>
          <button onClick={onToggle} className="rounded-md p-1.5 text-[#737373] hover:bg-white/[0.04] hover:text-[#F5F5F5] transition-colors" aria-label="Colapsar menú">
            {collapsed ? <Maximize2 className="h-4 w-4" /> : <Minimize2 className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
          {visible.map((item) => {
            const Icon = item.icon
            const active = pathname === item.href
            return (
              <Link key={item.name} href={item.href} title={collapsed ? item.name : undefined}
                className={cn("flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors",
                  active ? "bg-white/[0.09] text-white shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]" : "text-[#A1A1AA] hover:text-[#F5F5F7] hover:bg-white/[0.04]")}>
                <Icon className="h-[18px] w-[18px] shrink-0" />
                {!collapsed && <span className="truncate">{item.name}</span>}
              </Link>
            )
          })}
        </nav>

        <div className="p-3 border-t border-white/[0.06]">
          <button onClick={() => setProfileOpen(true)} className="w-full flex items-center gap-3 px-2 py-2 rounded-md hover:bg-white/[0.04] transition-colors text-left">
            <UserAvatar name={user.name} avatarUrl={user.avatarUrl} className="w-8 h-8 text-xs shrink-0" />
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium text-[#F5F5F5] truncate">{user.name}</p>
                <p className="text-[11px] text-[#737373] truncate">{user.role === "ADMIN" ? "Administrador" : "Operador"}</p>
              </div>
            )}
          </button>
          {!collapsed && (
            <a href="/api/auth/logout" className="mt-1 flex items-center gap-2.5 rounded-md px-3 py-2 text-[13px] text-[#737373] hover:text-[#F5F5F5] hover:bg-white/[0.04] transition-colors">
              <LogOut className="h-4 w-4 shrink-0" /> Cerrar sesión
            </a>
          )}
        </div>
      </aside>
      <ProfileDialog open={profileOpen} onOpenChange={setProfileOpen} user={user} />
    </>
  )
}
