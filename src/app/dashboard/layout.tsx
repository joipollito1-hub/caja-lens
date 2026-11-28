import { getSession } from "@/lib/auth"
import { redirect } from "next/navigation"
import { DashboardShell } from "@/components/layout/dashboard-shell"
import { autoCloseOverdueShifts } from "@/lib/auto-close"
import { SyncBeacon } from "@/components/layout/sync-beacon"

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession()
  if (!session) redirect("/login")
  try { await autoCloseOverdueShifts() } catch {}
  return (
    <DashboardShell user={session}>
      <SyncBeacon />
      {children}
    </DashboardShell>
  )
}
