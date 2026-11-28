// src/app/web/page.tsx
"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import Image from "next/image"
import { money, fmtDate, fmtTime } from "@/lib/format"
import {
  ResponsiveContainer, BarChart, Bar, AreaChart, Area,
  XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine,
} from "recharts"
import { ArrowDownLeft, ArrowUpRight, RefreshCw, LogOut } from "lucide-react"

type Range = "today" | "7d" | "month" | "year" | "all"

type DailyBucket = { date: string; label: string; total: number; cash: number; yape: number; credit: number; gastos: number; retiros: number; neto: number }

type Stats = {
  range: Range
  source: string
  user: { name: string; email: string; role: string }
  cash: number; yape: number; receivable: number; total: number
  period: {
    salesTotal: number; cashSales: number; yapeSales: number; creditSales: number; otherSales: number
    gastos: number; retiros: number; ingresos: number; neto: number; margen: number
    avgDaily: number; bestDay: { date: string; amount: number } | null; daysCount: number
    prevSalesTotal: number; changePct: number | null
  }
  daily: DailyBucket[]
  methods: { yape: number; efectivo: number; fiado: number; total: number }
  profitability: { ingresos: number; gastos: number; retiros: number; neto: number; margen: number }
  openShift: any
  movements: any[]
  shifts: any[]
}

const RANGES: { key: Range; label: string }[] = [
  { key: "today", label: "Hoy" },
  { key: "7d", label: "7 días" },
  { key: "month", label: "Este mes" },
  { key: "year", label: "Año" },
  { key: "all", label: "Todo" },
]

const MAGENTA = "#FF00B8"

// Apple Wallet style money display
function MoneyDisplay({ value, size = "md", highlight = false, small = false }: { value: number; size?: "sm" | "md" | "lg" | "hero"; highlight?: boolean; small?: boolean }) {
  const n = Number(value ?? 0)
  const sign = n < 0 ? "-" : ""
  const abs = Math.abs(n)
  const parts = abs.toFixed(2).split(".")
  const intPart = parts[0]
  const decPart = parts[1]
  const sizeMap = { sm: "text-sm", md: "text-base", lg: "text-xl", hero: "text-[34px] leading-none sm:text-5xl" }
  const symSize = { sm: "text-[10px]", md: "text-xs", lg: "text-sm", hero: "text-base sm:text-lg" }
  const decSize = { sm: "text-[10px]", md: "text-xs", lg: "text-sm", hero: "text-lg sm:text-xl" }
  return (
    <span className={`inline-flex items-baseline gap-0.5 ${sizeMap[size]} font-semibold tracking-tight tabular-nums ${highlight ? "text-[#FF00B8]" : "text-[#F5F5F7]"}`}>
      <span className={`${symSize[size]} text-[#5A5A63] font-medium`}>S/</span>
      <span>{sign}{intPart}</span>
      <span className={`${decSize[size]} text-[#5A5A63]`}>.{decPart}</span>
    </span>
  )
}

function fmtShortDate(ymd: string) {
  try {
    const [y, m, d] = ymd.split("-")
    const months = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]
    return `${parseInt(d)} ${months[parseInt(m) - 1]}`
  } catch { return ymd }
}

function CrystalTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null
  const p = payload[0]?.payload
  if (!p) return null
  const rows: [string, number, string?][] = [
    ["Venta total", p.venta, "#F5F5F7"],
    ["Efectivo", p.efectivo, "#9A9AA3"],
    ["Yape", p.yape, "#9A9AA3"],
    ["Gastos", p.gastos, "#9A9AA3"],
    ["Neto", p.neto, p.neto >= 0 ? "#22C55E" : "#EF4444"],
  ]
  return (
    <div className="rounded-2xl border border-white/10 bg-[#121216]/90 backdrop-blur-xl px-4 py-3 shadow-2xl min-w-[190px]">
      <p className="text-[11px] text-[#9A9AA3] mb-2 tabular-nums">{p.fullDate || label}</p>
      <div className="space-y-1.5">
        {rows.map(([k, v, c]) => (
          <div key={k} className="flex items-center justify-between gap-4">
            <span className="text-[11px] text-[#9A9AA3]">{k}</span>
            <span className="text-[12px] font-medium tabular-nums" style={{ color: c }}>{money(Number(v || 0))}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function WebDashboard() {
  const router = useRouter()
  const [range, setRange] = useState<Range>("today")
  const [data, setData] = useState<Stats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [users, setUsers] = useState<any[]>([])
  const [usersLoading, setUsersLoading] = useState(false)
  const [userMsg, setUserMsg] = useState<{ ok?: string; error?: string } | null>(null)
  const [userForm, setUserForm] = useState({ name: "", email: "", password: "", role: "OPERATOR" })
  const [creatingUser, setCreatingUser] = useState(false)
  const timerRef = useRef<any>(null)

  const loadUsers = useCallback(async () => {
    setUsersLoading(true)
    try {
      const res = await fetch("/api/web/users", { cache: "no-store" })
      if (res.ok) {
        const j = await res.json()
        setUsers(Array.isArray(j.users) ? j.users : [])
      }
    } catch {}
    setUsersLoading(false)
  }, [])

  const createUser = async (e: React.FormEvent) => {
    e.preventDefault()
    setCreatingUser(true)
    setUserMsg(null)
    try {
      const res = await fetch("/api/web/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(userForm),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j.error || "Error al crear usuario")
      setUserMsg({ ok: "Usuario creado." })
      setUserForm({ name: "", email: "", password: "", role: "OPERATOR" })
      loadUsers()
    } catch (err: any) {
      setUserMsg({ error: err?.message || "Error al crear usuario" })
    } finally {
      setCreatingUser(false)
    }
  }

  const deleteUser = async (id: string) => {
    if (!confirm("¿Eliminar este usuario?")) return
    setUserMsg(null)
    try {
      const res = await fetch(`/api/web/users?id=${encodeURIComponent(id)}`, { method: "DELETE" })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j.error || "Error al eliminar usuario")
      setUserMsg({ ok: "Usuario eliminado." })
      loadUsers()
    } catch (err: any) {
      setUserMsg({ error: err?.message || "Error al eliminar usuario" })
    }
  }

  const load = useCallback(async (r: Range = range, manual = false) => {
    if (manual) setRefreshing(true)
    try {
      const res = await fetch(`/api/web/stats?range=${r}`, { cache: "no-store" })
      if (res.status === 401) { router.push("/web/login"); return }
      if (!res.ok) throw new Error("Error al cargar datos")
      const json = await res.json()
      setData(json)
      setLastUpdate(new Date())
      setError("")
    } catch (e: any) {
      setError(e?.message || "Error de conexión")
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [range, router])

  useEffect(() => { load(range) }, [range, load])

  useEffect(() => {
    timerRef.current = setInterval(() => load(range), 30000)
    const onFocus = () => load(range)
    const onOnline = () => load(range)
    window.addEventListener("focus", onFocus)
    window.addEventListener("online", onOnline)
    return () => {
      clearInterval(timerRef.current)
      window.removeEventListener("focus", onFocus)
      window.removeEventListener("online", onOnline)
    }
  }, [range, load])

  useEffect(() => {
    if (data?.user?.role === "ADMIN") loadUsers()
  }, [data?.user?.role, loadUsers])

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" })
    router.push("/web/login")
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050505] text-[#F5F5F7] flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-2 border-white/10 border-t-[#FF00B8]" />
          <p className="mt-3 text-sm text-[#9A9AA3]">Cargando estadísticas…</p>
        </div>
      </div>
    )
  }

  if (error && !data) {
    return (
      <div className="min-h-screen bg-[#050505] text-[#F5F5F7] flex items-center justify-center p-4">
        <div className="rounded-[24px] border border-red-500/20 bg-red-500/5 p-6 text-center max-w-sm">
          <p className="text-red-400 font-medium">{error}</p>
          <button onClick={() => load(range, true)} className="mt-4 rounded-xl bg-[#FF00B8] px-4 py-2 text-sm text-white font-medium">Reintentar</button>
        </div>
      </div>
    )
  }

  const d = data!
  const p = d.period
  const isEmpty = p.salesTotal === 0 && p.gastos === 0 && p.retiros === 0

  // chart data
  const chartData = d.daily.map((b) => ({
    name: b.label,
    fullDate: fmtShortDate(b.date),
    venta: b.total,
    efectivo: b.cash,
    yape: b.yape,
    gastos: b.gastos,
    neto: b.neto,
    avg: p.avgDaily,
  }))

  const useArea = range === "month" || range === "year" || range === "all"

  // payment method breakdown
  const methTotalRaw = d.methods.total || 0
  const methTotal = methTotalRaw > 0 ? methTotalRaw : 1
  const yapePct = methTotalRaw > 0 ? Math.round((d.methods.yape / methTotal) * 100) : 0
  const efecPct = methTotalRaw > 0 ? Math.round((d.methods.efectivo / methTotal) * 100) : 0
  const fiadoPct = methTotalRaw > 0 ? Math.max(0, 100 - yapePct - efecPct) : 0

  const rangeLabel = RANGES.find((r) => r.key === range)?.label || "Hoy"

  return (
    <div className="min-h-screen bg-[#050505] text-[#F5F5F7]">
      {/* Sticky header */}
      <header className="sticky top-0 z-30 h-16 bg-[#050505]/80 backdrop-blur-xl border-b border-white/[0.06]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-full flex items-center justify-between">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-lg overflow-hidden border border-white/10 bg-[#111115] flex-shrink-0">
              <Image src="/logo.jpg" alt="Caja Lens" width={32} height={32} className="h-full w-full object-cover" priority />
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <span className="text-sm sm:text-base font-semibold tracking-tight truncate">Caja Lens</span>
              <span className="text-[10px] font-medium text-[#9A9AA3] bg-white/[0.06] px-2 py-0.5 rounded-full flex-shrink-0">Ventas</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 text-[11px] text-[#9A9AA3] tabular-nums">
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#22C55E] animate-pulse" />
                En vivo · 30s
              </span>
              {lastUpdate && <span className="text-[#5A5A63]">· {fmtTime(lastUpdate.toISOString())}</span>}
            </div>
            <button onClick={() => load(range, true)} disabled={refreshing} className="h-9 w-9 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-[#9A9AA3] hover:bg-white/[0.08] hover:text-[#F5F5F7] transition disabled:opacity-50" title="Actualizar">
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            </button>
            <button onClick={logout} className="h-9 w-9 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-[#9A9AA3] hover:bg-white/[0.08] hover:text-[#F5F5F7] transition" title="Cerrar sesión">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1200px] mx-auto px-4 sm:px-6 pb-14 space-y-5 pt-5">
        {/* Mobile live indicator */}
        <div className="sm:hidden flex items-center justify-between text-[11px] text-[#9A9AA3] tabular-nums">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#22C55E] animate-pulse" />
            En vivo · 30s
          </span>
          {lastUpdate && <span className="text-[#5A5A63]">{fmtTime(lastUpdate.toISOString())}</span>}
        </div>

        {/* Period selector */}
        <div className="flex justify-center sm:justify-start">
          <div className="inline-flex max-w-full overflow-x-auto rounded-full bg-[#0B0B0D] border border-white/[0.07] p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {RANGES.map((r) => (
              <button
                key={r.key}
                onClick={() => setRange(r.key)}
                className={`px-3.5 py-1.5 text-[12px] font-medium rounded-full transition-all whitespace-nowrap ${
                  range === r.key
                    ? "bg-[#18181D] text-[#F5F5F7] border border-white/10 shadow-sm"
                    : "text-[#9A9AA3] hover:text-[#F5F5F7] border border-transparent"
                }`}
                style={range === r.key ? { boxShadow: "inset 0 0 0 1px rgba(255,0,184,0.18)" } : {}}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {/* Row 1: Hero + Trend chart */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Hero sales card */}
          <div className="lg:col-span-5 rounded-[24px] bg-[#0B0B0D] border border-white/[0.07] p-5 sm:p-6 flex flex-col">
            <div className="flex items-center justify-between gap-2 mb-4">
              <p className="text-[11px] font-medium tracking-[0.12em] uppercase text-[#9A9AA3]">
                {range === "today" ? "Ventas de hoy" : `Ventas · ${rangeLabel.toLowerCase()}`}
              </p>
              {p.changePct !== null && (
                <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full flex-shrink-0 ${p.changePct >= 0 ? "bg-[#22C55E]/10 text-[#22C55E]" : "bg-[#EF4444]/10 text-[#EF4444]"}`}>
                  {p.changePct >= 0 ? "↗" : "↘"} {Math.abs(p.changePct).toFixed(1)}%
                </span>
              )}
              {p.changePct === null && p.salesTotal > 0 && (
                <span className="text-[10px] text-[#5A5A63] flex-shrink-0">Sin comparativa</span>
              )}
            </div>
            <div className="mb-6 overflow-hidden">
              <MoneyDisplay value={p.salesTotal} size="hero" highlight />
            </div>
            <div className="mt-auto pt-4 border-t border-white/[0.06] grid grid-cols-3 gap-2 sm:gap-4">
              <div className="min-w-0">
                <p className="text-[10px] text-[#5A5A63] uppercase tracking-wide mb-1 leading-tight">Promedio diario</p>
                <MoneyDisplay value={p.avgDaily} size="sm" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] text-[#5A5A63] uppercase tracking-wide mb-1 leading-tight">Mejor día</p>
                <MoneyDisplay value={p.bestDay?.amount ?? 0} size="sm" />
                {p.bestDay && <p className="text-[10px] text-[#5A5A63] mt-0.5 truncate">{fmtShortDate(p.bestDay.date)}</p>}
              </div>
              <div className="min-w-0">
                <p className="text-[10px] text-[#5A5A63] uppercase tracking-wide mb-1 leading-tight">Días registrados</p>
                <span className="text-sm font-semibold text-[#F5F5F7] tabular-nums">{p.daysCount}</span>
              </div>
            </div>
          </div>

          {/* Trend chart */}
          <div className="lg:col-span-7 rounded-[24px] bg-[#0B0B0D] border border-white/[0.07] p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <p className="text-[11px] font-medium tracking-[0.12em] uppercase text-[#9A9AA3]">Evolución de ventas</p>
              {p.avgDaily > 0 && (
                <span className="text-[10px] text-[#5A5A63]">— promedio diario</span>
              )}
            </div>
            {isEmpty ? (
              <div className="h-[260px] flex items-center justify-center text-center">
                <p className="text-sm text-[#5A5A63]">Aún no hay ventas registradas en este período</p>
              </div>
            ) : (
              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  {useArea ? (
                    <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="gradMagenta" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={MAGENTA} stopOpacity={0.28} />
                          <stop offset="100%" stopColor={MAGENTA} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="rgba(255,255,255,0.04)" vertical={false} />
                      <XAxis dataKey="name" tick={{ fill: "#71717A", fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: "#71717A", fontSize: 11 }} axisLine={false} tickLine={false} width={40} tickFormatter={(v) => `S/${v}`} />
                      {p.avgDaily > 0 && <ReferenceLine y={p.avgDaily} stroke="rgba(255,255,255,0.15)" strokeDasharray="4 4" />}
                      <Tooltip content={<CrystalTooltip />} cursor={{ stroke: "rgba(255,255,255,0.08)" }} />
                      <Area type="monotone" dataKey="venta" stroke={MAGENTA} strokeWidth={2.2} fill="url(#gradMagenta)" activeDot={{ r: 4, fill: MAGENTA, stroke: "#0B0B0D", strokeWidth: 2 }} />
                    </AreaChart>
                  ) : (
                    <BarChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                      <CartesianGrid stroke="rgba(255,255,255,0.04)" vertical={false} />
                      <XAxis dataKey="name" tick={{ fill: "#71717A", fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: "#71717A", fontSize: 11 }} axisLine={false} tickLine={false} width={40} tickFormatter={(v) => `S/${v}`} />
                      {p.avgDaily > 0 && <ReferenceLine y={p.avgDaily} stroke="rgba(255,255,255,0.15)" strokeDasharray="4 4" />}
                      <Tooltip content={<CrystalTooltip />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
                      <Bar dataKey="venta" fill={MAGENTA} radius={[8, 8, 2, 2]} maxBarSize={32} activeBar={{ fill: "#FF33C6" }} />
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        {/* Row 2: Payment methods + Profitability */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Payment methods */}
          <div className="lg:col-span-6 rounded-[24px] bg-[#0B0B0D] border border-white/[0.07] p-5 sm:p-6">
            <p className="text-[11px] font-medium tracking-[0.12em] uppercase text-[#9A9AA3] mb-4">Ventas por método de pago</p>
            {isEmpty ? (
              <p className="text-sm text-[#5A5A63]">Sin ventas en este período</p>
            ) : (
              <>
                <div className="h-3 rounded-full flex overflow-hidden gap-1.5 mb-5 bg-white/[0.04]">
                  {yapePct > 0 && <div className="h-full rounded-full" style={{ width: `${yapePct}%`, background: MAGENTA }} />}
                  {efecPct > 0 && <div className="h-full rounded-full bg-[#F5F5F7]" style={{ width: `${efecPct}%` }} />}
                  {fiadoPct > 0 && <div className="h-full rounded-full bg-[#52525B]" style={{ width: `${fiadoPct}%` }} />}
                </div>
                <div className="space-y-3">
                  <MethodRow color={MAGENTA} name="Yape" pct={yapePct} amount={d.methods.yape} />
                  <MethodRow color="#F5F5F7" name="Efectivo" pct={efecPct} amount={d.methods.efectivo} />
                  <MethodRow color="#52525B" name="Fiado / Por cobrar" pct={fiadoPct} amount={d.methods.fiado} />
                </div>
                <div className="mt-4 pt-3 border-t border-white/[0.06] flex justify-between items-center">
                  <span className="text-[11px] text-[#9A9AA3]">Total vendido</span>
                  <MoneyDisplay value={d.methods.total} size="md" />
                </div>
              </>
            )}
          </div>

          {/* Profitability */}
          <div className="lg:col-span-6 rounded-[24px] bg-[#0B0B0D] border border-white/[0.07] p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <p className="text-[11px] font-medium tracking-[0.12em] uppercase text-[#9A9AA3]">Rentabilidad y flujo</p>
              {p.salesTotal > 0 && (
                <span className="text-[11px] text-[#9A9AA3]">Margen operativo: <span className="text-[#F5F5F7] font-medium">{p.margen.toFixed(1)}%</span></span>
              )}
            </div>
            {isEmpty ? (
              <p className="text-sm text-[#5A5A63]">Sin datos en este período</p>
            ) : (
              <>
                <div className="mb-5">
                  <p className="text-[10px] text-[#5A5A63] uppercase tracking-wide mb-1">Flujo neto</p>
                  <MoneyDisplay value={p.neto} size="lg" highlight={p.neto >= 0} />
                </div>
                <div className="space-y-3">
                  <HBar label="Ingresos / Ventas" value={p.salesTotal + p.ingresos} max={Math.max(p.salesTotal + p.ingresos, 1)} color={MAGENTA} />
                  <HBar label="Gastos operativos" value={p.gastos} max={Math.max(p.salesTotal + p.ingresos, 1)} color="rgba(245,245,247,0.4)" />
                  <HBar label="Retiros personales" value={p.retiros} max={Math.max(p.salesTotal + p.ingresos, 1)} color="#52525B" note="No operativo" />
                </div>
              </>
            )}
          </div>
        </div>

        {/* Row 3: Operational context strip */}
        <div className="rounded-[24px] bg-[#0B0B0D] border border-white/[0.07] grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.06]">
          <StripItem label="Estado de caja">
            {d.openShift ? (
              <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full border ${
                d.openShift.status === "OPEN"
                  ? "text-[#22C55E] bg-[#22C55E]/10 border-[#22C55E]/20"
                  : "text-[#9A9AA3] bg-white/[0.04] border-white/[0.08]"
              }`}>
                <span className={`h-1.5 w-1.5 rounded-full ${d.openShift.status === "OPEN" ? "bg-[#22C55E]" : "bg-[#9A9AA3]"}`} />
                {d.openShift.status === "OPEN" ? "Abierta" : "Cerrada"}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full border text-[#5A5A63] bg-white/[0.03] border-white/[0.06]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#5A5A63]" />
                Sin abrir
              </span>
            )}
            {d.openShift && <p className="text-[10px] text-[#5A5A63] mt-1.5 tabular-nums">{fmtDate(d.openShift.date, "dd MMM · HH:mm")}</p>}
          </StripItem>
          <StripItem label="Disponible real">
            <MoneyDisplay value={d.total} size="md" />
            <p className="text-[10px] text-[#5A5A63] mt-0.5">Efec + Yape</p>
          </StripItem>
          <StripItem label="Desglose en caja">
            <p className="text-sm font-medium text-[#F5F5F7] tabular-nums">
              {money(d.cash)} <span className="text-[#5A5A63]">·</span> {money(d.yape)}
            </p>
            <p className="text-[10px] text-[#5A5A63] mt-0.5">Efec · Yape</p>
          </StripItem>
          <StripItem label="Por cobrar">
            <MoneyDisplay value={d.receivable} size="md" />
            <p className="text-[10px] text-[#5A5A63] mt-0.5">Deuda de clientes</p>
          </StripItem>
        </div>

        {/* Row 4: Sales by day + Recent movements */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Sales by day */}
          <div className="lg:col-span-7 rounded-[24px] bg-[#0B0B0D] border border-white/[0.07] p-5 sm:p-6">
            <p className="text-[11px] font-medium tracking-[0.12em] uppercase text-[#9A9AA3] mb-4">Historial de ventas por día</p>
            {d.daily.length === 0 ? (
              <p className="text-sm text-[#5A5A63] py-8 text-center">Sin ventas en este período</p>
            ) : (
              <div className="overflow-x-auto -mx-2">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-[10px] uppercase tracking-wide text-[#5A5A63] border-b border-white/[0.06]">
                      <th className="text-left font-medium py-2 px-2">Fecha</th>
                      <th className="text-right font-medium py-2 px-2">Venta total</th>
                      <th className="text-right font-medium py-2 px-2 hidden sm:table-cell">Efec / Yape</th>
                      <th className="text-right font-medium py-2 px-2 hidden md:table-cell">Gastos</th>
                      <th className="text-right font-medium py-2 px-2">Neto</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {d.daily.map((b) => (
                      <tr key={b.date} className="hover:bg-white/[0.02] transition">
                        <td className="py-2.5 px-2 text-[#F5F5F7]">{fmtShortDate(b.date)}</td>
                        <td className="py-2.5 px-2 text-right tabular-nums font-medium text-[#F5F5F7]">{money(b.total)}</td>
                        <td className="py-2.5 px-2 text-right tabular-nums text-[#9A9AA3] hidden sm:table-cell">{money(b.cash)} / {money(b.yape)}</td>
                        <td className="py-2.5 px-2 text-right tabular-nums text-[#9A9AA3] hidden md:table-cell">{money(b.gastos)}</td>
                        <td className={`py-2.5 px-2 text-right tabular-nums font-medium ${b.neto >= 0 ? "text-[#22C55E]" : "text-[#EF4444]"}`}>{money(b.neto)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Recent movements */}
          <div className="lg:col-span-5 rounded-[24px] bg-[#0B0B0D] border border-white/[0.07] p-5 sm:p-6">
            <p className="text-[11px] font-medium tracking-[0.12em] uppercase text-[#9A9AA3] mb-4">Últimos movimientos</p>
            {d.movements.length === 0 ? (
              <p className="text-sm text-[#5A5A63] py-8 text-center">Sin movimientos</p>
            ) : (
              <div className="space-y-1">
                {d.movements.slice(0, 12).map((m: any) => {
                  const amt = Number(m.amount)
                  const isNeg = amt < 0 || m.type === "EXPENSE" || m.type === "WITHDRAWAL" || m.type === "TRANSFER_OUT"
                  return (
                    <div key={m.id} className="flex items-center gap-3 py-2 border-b border-white/[0.04] last:border-0">
                      <div className={`h-8 w-8 rounded-full flex items-center justify-center flex-shrink-0 ${isNeg ? "bg-[#EF4444]/10 text-[#EF4444]" : "bg-[#22C55E]/10 text-[#22C55E]"}`}>
                        {isNeg ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownLeft className="h-4 w-4" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[12px] font-medium text-[#F5F5F7] truncate">{m.category || m.type}</p>
                        <p className="text-[10px] text-[#5A5A63] truncate">{m.description || fmtTime(m.created_at || m.date)}</p>
                      </div>
                      <span className={`text-[12px] font-semibold tabular-nums whitespace-nowrap ${isNeg ? "text-[#EF4444]" : "text-[#22C55E]"}`}>
                        {isNeg ? "-" : "+"}{money(Math.abs(amt))}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {d.user?.role === "ADMIN" && (
          <div className="rounded-[24px] bg-[#0B0B0D] border border-white/[0.07] p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <p className="text-[11px] font-medium tracking-[0.12em] uppercase text-[#9A9AA3]">Usuarios de la web</p>
              <span className="text-[10px] text-[#5A5A63]">Solo admin</span>
            </div>

            <form onSubmit={createUser} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mb-5">
              <input value={userForm.name} onChange={(e)=>setUserForm(f=>({...f,name:e.target.value}))} placeholder="Nombre" required className="h-10 rounded-xl bg-[#121216] border border-white/[0.08] px-3 text-[13px] text-[#F5F5F7] outline-none focus:border-[#FF00B8]/60" />
              <input value={userForm.email} onChange={(e)=>setUserForm(f=>({...f,email:e.target.value}))} placeholder="Correo" type="email" required className="h-10 rounded-xl bg-[#121216] border border-white/[0.08] px-3 text-[13px] text-[#F5F5F7] outline-none focus:border-[#FF00B8]/60" />
              <input value={userForm.password} onChange={(e)=>setUserForm(f=>({...f,password:e.target.value}))} placeholder="Contraseña (mín. 8)" type="password" minLength={8} required className="h-10 rounded-xl bg-[#121216] border border-white/[0.08] px-3 text-[13px] text-[#F5F5F7] outline-none focus:border-[#FF00B8]/60" />
              <select value={userForm.role} onChange={(e)=>setUserForm(f=>({...f,role:e.target.value}))} className="h-10 rounded-xl bg-[#121216] border border-white/[0.08] px-3 text-[13px] text-[#F5F5F7] outline-none focus:border-[#FF00B8]/60">
                <option value="OPERATOR">Operador</option>
                <option value="ADMIN">Administrador</option>
              </select>
              <button type="submit" disabled={creatingUser} className="h-10 rounded-xl bg-[#FF00B8] text-[13px] font-semibold text-white hover:brightness-110 disabled:opacity-60 transition">
                {creatingUser ? "Creando…" : "Crear usuario"}
              </button>
            </form>

            {userMsg?.error && <p className="text-[12px] text-red-300 mb-3">{userMsg.error}</p>}
            {userMsg?.ok && <p className="text-[12px] text-[#22C55E] mb-3">{userMsg.ok}</p>}

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-[10px] uppercase tracking-wide text-[#5A5A63] border-b border-white/[0.06]">
                    <th className="text-left font-medium py-2 pr-3">Nombre</th>
                    <th className="text-left font-medium py-2 pr-3">Correo</th>
                    <th className="text-left font-medium py-2 pr-3">Rol</th>
                    <th className="text-left font-medium py-2 pr-3">Estado</th>
                    <th className="text-right font-medium py-2">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {usersLoading ? (
                    <tr><td colSpan={5} className="py-3 text-[12px] text-[#5A5A63]">Cargando…</td></tr>
                  ) : users.length === 0 ? (
                    <tr><td colSpan={5} className="py-3 text-[12px] text-[#5A5A63]">Sin usuarios</td></tr>
                  ) : users.map((u) => (
                    <tr key={u.id}>
                      <td className="py-2.5 pr-3 text-[#F5F5F7]">{u.name}</td>
                      <td className="py-2.5 pr-3 text-[#9A9AA3]">{u.email}</td>
                      <td className="py-2.5 pr-3"><span className={u.role === "ADMIN" ? "text-[#FF00B8]" : "text-[#9A9AA3]"}>{u.role === "ADMIN" ? "Administrador" : "Operador"}</span></td>
                      <td className="py-2.5 pr-3 text-[#9A9AA3]">{u.active ? "Activo" : "Inactivo"}</td>
                      <td className="py-2.5 text-right">
                        <button onClick={() => deleteUser(u.id)} className="text-[11px] text-red-400 hover:text-red-300 px-2 py-1 rounded-lg hover:bg-red-500/10 transition">Eliminar</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <p className="text-[10px] text-[#5A5A63] text-center pb-2">
          Monitor — solo lectura · {d.source === "cloud" ? "Nube" : "Local"} · {lastUpdate ? fmtTime(lastUpdate.toISOString()) : ""}
        </p>
      </main>
    </div>
  )
}

function MethodRow({ color, name, pct, amount }: { color: string; name: string; pct: number; amount: number }) {
  const safePct = Number.isFinite(pct) ? pct : 0
  return (
    <div className="flex items-center gap-2 sm:gap-3">
      <span className="h-2.5 w-2.5 rounded-full flex-shrink-0" style={{ background: color }} />
      <span className="text-[12px] text-[#F5F5F7] flex-1 min-w-0 truncate">{name}</span>
      <span className="text-[10px] text-[#9A9AA3] tabular-nums px-2 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.06] min-w-[40px] text-center flex-shrink-0">{safePct}%</span>
      <span className="text-[12px] font-medium text-[#F5F5F7] tabular-nums text-right flex-shrink-0">{money(amount)}</span>
    </div>
  )
}

function HBar({ label, value, max, color, note }: { label: string; value: number; max: number; color: string; note?: string }) {
  const pct = max > 0 ? Math.min(100, (Math.abs(value) / max) * 100) : 0
  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="text-[11px] text-[#9A9AA3] min-w-0 truncate">{label}{note && <span className="text-[9px] text-[#5A5A63] ml-1">({note})</span>}</span>
        <span className="flex-shrink-0"><MoneyDisplay value={value} size="sm" /></span>
      </div>
      <div className="h-2 rounded-full bg-white/[0.05] overflow-hidden">
        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  )
}

function StripItem({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="p-4 sm:p-5 min-w-0">
      <p className="text-[10px] font-medium tracking-[0.12em] uppercase text-[#5A5A63] mb-2">{label}</p>
      {children}
    </div>
  )
}
