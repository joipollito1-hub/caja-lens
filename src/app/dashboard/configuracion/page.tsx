import { redirect } from "next/navigation"
import { db } from "@/lib/db"
import { requireAdmin } from "@/lib/auth"
import ConfigForm from "./config-form"

export const dynamic = "force-dynamic"

export default async function ConfiguracionPage() {
  try {
    await requireAdmin()
  } catch (e: any) {
    if (e?.status === 403) redirect("/dashboard")
    throw e
  }
  const [configs, users] = await Promise.all([
    db.config.findMany(),
    db.user.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, name: true, email: true, role: true, active: true, createdAt: true } }),
  ])
  const cfg = Object.fromEntries(configs.map((c) => [c.key, c.value]))
  return <ConfigForm cfg={cfg} users={users.map(u => ({ ...u, createdAt: u.createdAt.toISOString() }))} />
}
