"use client"

import { useState } from "react"
import { Sidebar } from "./sidebar"
import { Topbar } from "./topbar"
import type { SessionUser } from "@/lib/auth"

import { SyncProvider } from "@/components/sync-provider"

export function DashboardShell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false)
  return (
    <div className="flex h-screen bg-[#050505] text-[#F5F5F5] overflow-hidden">
      <SyncProvider />
      <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((v) => !v)} user={user} />
      <div className="flex flex-1 flex-col min-w-0">
        <Topbar user={user} />
        <main className="flex-1 overflow-y-auto bg-[#070707] p-5 md:p-7">{children}</main>
      </div>
    </div>
  )
}
