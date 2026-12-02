// src/app/web/page.tsx
"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import Image from "next/image"
import { fmtDate, fmtTime } from "@/lib/format"
import {
  ResponsiveContainer, AreaChart, Area,
  XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine,
} from "recharts"
import {
  ArrowDownLeft, ArrowUpRight, ArrowLeftRight,
  RefreshCw, LogOut, LayoutGrid, Users, ListFilter,
} from "lucide-react"

type Range = "today" | "7d" | "month" | "year" | "all"
type DesktopView = "overview" | "team"
type MobileTab = "movimientos" | "metodos" | "historial"
type MobileNav = "resumen" | "movimientos" | "usuarios"

type DailyBucket = {
  date: string
  label: string
  total: number
  cash: number
  yape: number
  credit: number
  gastos: number
  retiros: number
  ingresos?: number
  transfers?: number
  yapeToCash?: number
  cashToYape?: number
  neto: number
}

type Stats = {
  range: Range
  source: string
  user: { name: string; email: string; role: string }
  cash: number
  yape: number
  receivable: number
  total: number
  overview?: { todaySales: number; monthSales: number; yearSales: number; yearDaily?: DailyBucket[] }
  period: {
    salesTotal: number
    cashSales: number
    yapeSales: number
    creditSales: number
    otherSales: number
    gastos: number
    retiros: number
    ingresos: number
    transfers?: number
    yapeToCash?: number
    cashToYape?: number
    neto: number
    margen: number
    avgDaily: number
    bestDay: { date: string; amount: number } | null
    daysCount: number
    prevSalesTotal: number
    changePct: number | null
  }
  daily: DailyBucket[]
  methods: { yape: number; efectivo: number; fiado: number; total: number }
  profitability: { ingresos: number; gastos: number; retiros: number; neto: number; margen: number }
  openShift: any
  movements: any[]
  shifts: any[]
  wallet?: {
    ownerName: string
    avatarUrl: string
    currentCashDebt: number
    currentCreditDebt: number
    historicalWithdrawalsTotal: number
    priorDebtBeforeApp: number
  } | null
}

const RANGES: { key: Range; label: string; short: string }[] = [
  { key: "today", label: "Hoy", short: "Hoy" },
  { key: "7d", label: "7 días", short: "7d" },
  { key: "month", label: "Este mes", short: "Mes" },
  { key: "year", label: "Año", short: "Año" },
  { key: "all", label: "Todo", short: "Todo" },
]

const ACCENT = "#3B82F6"
const EMERALD = "#34D399"
const CORAL = "#F87171"

function fmtMoney(value: number) {
  const n = Number(value ?? 0)
  const sign = n < 0 ? "-" : ""
  const abs = Math.abs(n)
  const [intRaw, dec] = abs.toFixed(2).split(".")
  const intFmt = Number(intRaw).toLocaleString("en-US")
  return `${sign}S/ ${intFmt}.${dec}`
}

function MoneyDisplay({
  value,
  size = "md",
  tone = "default",
}: {
  value: number
  size?: "xs" | "sm" | "md" | "lg" | "hero"
  tone?: "default" | "positive" | "negative" | "amber" | "muted"
}) {
  const n = Number(value ?? 0)
  const sign = n < 0 ? "-" : ""
  const abs = Math.abs(n)
  const [intRaw, dec] = abs.toFixed(2).split(".")
  const intPart = Number(intRaw).toLocaleString("en-US")

  const sizeMap = {
    xs: "text-[13px]",
    sm: "text-[15px]",
    md: "text-lg",
    lg: "text-[26px] leading-tight",
    hero: "text-[30px] sm:text-[32px] leading-none",
  }
  const symMap = {
    xs: "text-[10px]",
    sm: "text-[11px]",
    md: "text-xs",
    lg: "text-sm",
    hero: "text-base",
  }
  const decMap = {
    xs: "text-[11px]",
    sm: "text-xs",
    md: "text-sm",
    lg: "text-[18px]",
    hero: "text-[20px]",
  }
  const toneColor = {
    default: "text-white",
    positive: "text-[#34D399]",
    negative: "text-[#F87171]",
    amber: "text-[#FBBF24]",
    muted: "text-[#A1A1AA]",
  }[tone]

  return (
    <span className={`inline-flex items-baseline gap-1 font-semibold tracking-tight tabular-nums ${sizeMap[size]} ${toneColor}`}>
      <span className={`${symMap[size]} font-medium text-[#A1A1AA]`}>{sign}S/</span>
      <span>{intPart}</span>
      <span className={`${decMap[size]} font-medium text-[#D4D4D8]`}>.{dec}</span>
    </span>
  )
}

function fmtShortDate(ymd: string) {
  try {
    const [, m, d] = ymd.split("-")
    const months = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]
    return `${parseInt(d, 10)} ${months[parseInt(m, 10) - 1]}`
  } catch {
    return ymd
  }
}

function AppleTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null
  const p = payload[0]?.payload
  if (!p) return null
  const rows: [string, number, string][] = [
    ["Ventas", p.venta, ACCENT],
    ["Efectivo", p.efectivo, "#E4E4E7"],
    ["Yape", p.yape, "#A1A1AA"],
    ["Gastos", p.gastos, CORAL],
    ...(Number(p.transferencias || 0) > 0 ? [["Transferencias", p.transferencias, "#38BDF8"] as [string, number, string]] : []),
    ["Flujo neto", p.neto, p.neto >= 0 ? EMERALD : CORAL],
  ]
  return (
    <div className="rounded-xl border border-white/10 bg-[rgba(20,20,24,0.92)] backdrop-blur-xl px-3.5 py-2.5 shadow-2xl min-w-[185px]">
      <p className="text-[11px] font-medium text-[#A1A1AA] mb-2 tabular-nums border-b border-white/[0.06] pb-1.5">
        {p.fullDate || label}
      </p>
      <div className="space-y-1">
        {rows.map(([k, v, c]) => (
          <div key={k} className="flex items-center justify-between gap-4">
            <span className="text-[11px] text-[#A1A1AA]">{k}</span>
            <span className="text-[12px] font-medium tabular-nums" style={{ color: c }}>
              {fmtMoney(Number(v || 0))}
            </span>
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

  // Navigation & interactive state
  const [desktopView, setDesktopView] = useState<DesktopView>("overview")
  const [mobileNav, setMobileNav] = useState<MobileNav>("resumen")
  const [mobileTab, setMobileTab] = useState<MobileTab>("movimientos")
  const [seriesVisible, setSeriesVisible] = useState({ venta: true, neto: true, gastos: true })

  // Team management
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
      setUserMsg({ ok: "Usuario creado correctamente." })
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

  const fontStyle = {
    fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", Inter, sans-serif',
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0B0B0D] text-white flex items-center justify-center" style={fontStyle}>
        <div className="text-center">
          <div className="inline-block h-7 w-7 animate-spin rounded-full border-2 border-white/15 border-t-[#3B82F6]" />
          <p className="mt-3 text-[13px] text-[#A1A1AA]">Cargando resumen financiero…</p>
        </div>
      </div>
    )
  }

  if (error && !data) {
    return (
      <div className="min-h-screen bg-[#0B0B0D] text-white flex items-center justify-center p-4" style={fontStyle}>
        <div className="rounded-xl border border-white/[0.08] bg-[#141418] p-6 text-center max-w-sm">
          <p className="text-[#F87171] text-sm font-medium">{error}</p>
          <button onClick={() => load(range, true)} className="mt-4 rounded-lg bg-[#3B82F6] px-4 py-2 text-[13px] text-white font-medium hover:bg-[#2563EB] transition">
            Reintentar
          </button>
        </div>
      </div>
    )
  }

  const d = data!
  const p = d.period
  const isAdmin = d.user?.role === "ADMIN"
  const isEmpty =
    p.salesTotal === 0 &&
    p.gastos === 0 &&
    p.retiros === 0 &&
    (p.ingresos || 0) === 0 &&
    (p.transfers || 0) === 0 &&
    d.movements.length === 0

  const sourceDaily = d.overview?.yearDaily && d.overview.yearDaily.length > 0 ? d.overview.yearDaily : d.daily
  const baseChartData = sourceDaily.map((b) => ({
    name: b.label,
    fullDate: fmtShortDate(b.date),
    venta: b.total,
    efectivo: b.cash,
    yape: b.yape,
    gastos: b.gastos,
    transferencias: b.transfers || 0,
    neto: b.neto,
    avg: p.avgDaily,
  }))
  const chartData =
    baseChartData.length === 1
      ? [{ name: "00:00", fullDate: "Inicio del día", venta: 0, efectivo: 0, yape: 0, gastos: 0, transferencias: 0, neto: 0, avg: p.avgDaily }, ...baseChartData]
      : baseChartData

  const methTotalRaw = d.methods.total || 0
  const methTotal = methTotalRaw > 0 ? methTotalRaw : 1
  const yapePct = methTotalRaw > 0 ? Math.round((d.methods.yape / methTotal) * 100) : 0
  const efecPct = methTotalRaw > 0 ? Math.round((d.methods.efectivo / methTotal) * 100) : 0
  const fiadoPct = methTotalRaw > 0 ? Math.max(0, 100 - yapePct - efecPct) : 0

  const shiftOpen = d.openShift?.status === "OPEN"
  const rangeLabel = RANGES.find((r) => r.key === range)?.label || "Hoy"

  const toggleSeries = (k: "venta" | "neto" | "gastos") => {
    setSeriesVisible((prev) => {
      const next = { ...prev, [k]: !prev[k] }
      if (!next.venta && !next.neto && !next.gastos) return prev
      return next
    })
  }

  return (
    <div className="min-h-screen bg-[#0B0B0D] text-[#F5F5F7] antialiased" style={fontStyle}>
      {/* Frosted Apple Header */}
      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[rgba(20,20,24,0.78)] backdrop-blur-md">
        <div className="max-w-[1280px] mx-auto px-4 md:px-6">
          {/* Top bar row */}
          <div className="h-[60px] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-8 w-8 rounded-full overflow-hidden border border-white/15 bg-[#141418] flex-shrink-0">
                <Image src="/logo.jpg" alt="Caja Lens" width={32} height={32} className="h-full w-full object-cover" priority />
              </div>
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-[15px] font-semibold tracking-tight text-white truncate">Caja Lens</span>
                <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full border ${
                  shiftOpen
                    ? "bg-[#34D399]/10 text-[#34D399] border-[#34D399]/20"
                    : "bg-white/[0.04] text-[#A1A1AA] border-white/[0.08]"
                }`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${shiftOpen ? "bg-[#34D399]" : "bg-[#71717A]"}`} />
                  <span className="hidden sm:inline">{shiftOpen ? "Caja Abierta" : "Caja Cerrada"}</span>
                  <span className="sm:hidden">{shiftOpen ? "Abierta" : "Cerrada"}</span>
                  {d.openShift && (
                    <span className="hidden md:inline text-[#A1A1AA] tabular-nums">
                      · {fmtDate(d.openShift.date, "HH:mm")}
                    </span>
                  )}
                </span>
                <span className="hidden lg:inline-flex items-center gap-1.5 text-[11px] text-[#71717A] tabular-nums">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#34D399] animate-pulse" />
                  En vivo · 30s
                </span>
              </div>
            </div>

            {/* Desktop controls */}
            <div className="flex items-center gap-2.5">
              {isAdmin && (
                <div className="hidden md:inline-flex items-center rounded-lg bg-[#0B0B0D]/80 border border-white/[0.07] p-0.5">
                  <button
                    onClick={() => setDesktopView("overview")}
                    className={`px-3 py-1 text-[12px] font-medium rounded-md transition ${
                      desktopView === "overview" ? "bg-[#3B82F6] text-white" : "text-[#A1A1AA] hover:text-white"
                    }`}
                  >
                    Resumen
                  </button>
                  <button
                    onClick={() => setDesktopView("team")}
                    className={`px-3 py-1 text-[12px] font-medium rounded-md transition ${
                      desktopView === "team" ? "bg-[#3B82F6] text-white" : "text-[#A1A1AA] hover:text-white"
                    }`}
                  >
                    Equipo y accesos
                  </button>
                </div>
              )}

              {/* Desktop segmented range control */}
              {desktopView === "overview" && (
                <div className="hidden md:inline-flex items-center rounded-lg bg-[#0B0B0D]/80 border border-white/[0.07] p-0.5">
                  {RANGES.map((r) => (
                    <button
                      key={r.key}
                      onClick={() => setRange(r.key)}
                      className={`px-3 py-1 text-[12px] font-medium rounded-md transition whitespace-nowrap ${
                        range === r.key
                          ? "bg-[#1E1E24] text-white border border-white/10 shadow-sm"
                          : "text-[#A1A1AA] hover:text-white border border-transparent"
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              )}

              <button
                onClick={() => load(range, true)}
                disabled={refreshing}
                className="h-9 w-9 rounded-lg bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-[#A1A1AA] hover:bg-white/[0.08] hover:text-white transition disabled:opacity-50"
                title="Actualizar"
              >
                <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
              </button>
              <button
                onClick={logout}
                className="h-9 w-9 rounded-lg bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-[#A1A1AA] hover:bg-white/[0.08] hover:text-white transition"
                title="Cerrar sesión"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Mobile segmented range control */}
          {mobileNav === "resumen" && (
            <div className="md:hidden pb-3">
              <div className="grid grid-cols-5 gap-1 rounded-lg bg-[#0B0B0D]/90 border border-white/[0.07] p-1">
                {RANGES.map((r) => (
                  <button
                    key={r.key}
                    onClick={() => setRange(r.key)}
                    className={`py-1.5 text-[12px] font-medium rounded-md transition text-center ${
                      range === r.key
                        ? "bg-[#3B82F6] text-white shadow-sm"
                        : "text-[#A1A1AA]"
                    }`}
                  >
                    {r.short}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </header>

      <main className="max-w-[1280px] mx-auto px-4 md:px-6 pt-5 pb-24 md:pb-12 space-y-5">
        {/* ================= DESKTOP VIEW ================= */}
        <div className="hidden md:block space-y-5">
          {desktopView === "team" && isAdmin ? (
            <TeamPanel
              users={users}
              loading={usersLoading}
              userForm={userForm}
              setUserForm={setUserForm}
              createUser={createUser}
              creatingUser={creatingUser}
              deleteUser={deleteUser}
              userMsg={userMsg}
              currentEmail={d.user?.email}
            />
          ) : (
            <>
              {/* Aura Bank / Wallet Cards Hero + Mi Billetera */}
              <div className="grid grid-cols-12 gap-4">
                <div className="col-span-12 lg:col-span-8 rounded-2xl bg-white/[0.03] backdrop-blur-xl border border-white/[0.08] p-5 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div className="wallet-smoke wallet-smoke-green wallet-card-hover relative overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-emerald-500/20 via-[#16181D] to-[#0B0C10] p-4 shadow-xl">
                    <div className="relative z-10 flex items-center justify-between text-[10px] text-[#A1A1AA]">
                      <span className="font-medium text-white/90">CAJA LENS</span>
                      <span className="text-[#34D399] font-medium">EFECTIVO</span>
                    </div>
                    <div className="relative z-10 mt-4">
                      <span className="text-[10px] text-[#A1A1AA] block">Efectivo físico</span>
                      <span className="text-xl font-semibold text-white tabular-nums tracking-tight">{fmtMoney(d.cash)}</span>
                    </div>
                    <div className="relative z-10 mt-3 flex items-center justify-between text-[9px] text-[#71717A] tracking-widest">
                      <span>•••• CASH</span>
                      <span>ACTIVO</span>
                    </div>
                  </div>
                  <div className="wallet-smoke wallet-card-hover relative overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-[#3B82F6]/25 via-[#151824] to-[#0B0C10] p-4 shadow-xl">
                    <div className="relative z-10 flex items-center justify-between text-[10px] text-[#A1A1AA]">
                      <span className="font-medium text-white/90">YAPE DIGITAL</span>
                      <span className="text-[#3B82F6] font-medium">ONLINE</span>
                    </div>
                    <div className="relative z-10 mt-4">
                      <span className="text-[10px] text-[#A1A1AA] block">Billetera Yape</span>
                      <span className="text-xl font-semibold text-white tabular-nums tracking-tight">{fmtMoney(d.yape)}</span>
                    </div>
                    <div className="relative z-10 mt-3 flex items-center justify-between text-[9px] text-[#71717A] tracking-widest">
                      <span>•••• YAPE</span>
                      <span>SYNC</span>
                    </div>
                  </div>
                  <div className="wallet-smoke wallet-smoke-amber wallet-card-hover relative overflow-hidden rounded-2xl border border-amber-400/20 bg-gradient-to-br from-amber-500/20 via-[#1B1610] to-[#0B0907] p-4 shadow-xl">
                    <div className="relative z-10 flex items-center justify-between text-[10px] text-amber-200/80">
                      <span className="font-medium">POR COBRAR</span>
                      <span className="text-amber-400 font-medium">FIADO</span>
                    </div>
                    <div className="relative z-10 mt-4">
                      <span className="text-[10px] text-[#A1A1AA] block">Saldo pendiente</span>
                      <span className="text-xl font-semibold text-amber-400 tabular-nums tracking-tight">{fmtMoney(d.receivable)}</span>
                    </div>
                    <div className="relative z-10 mt-3 flex items-center justify-between text-[9px] text-amber-200/40 tracking-widest">
                      <span>•••• FIADO</span>
                      <span>CRÉDITO</span>
                    </div>
                  </div>
                </div>

                {d.wallet ? (
                  <div className="wallet-smoke wallet-card-hover col-span-12 lg:col-span-4 relative overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-[#1E222B] via-[#12141A] to-[#08090C] p-5 shadow-xl flex flex-col justify-between">
                    <div className="relative z-10 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={d.wallet.avatarUrl || "/images/kakaktito.jpg"}
                          alt={d.wallet.ownerName}
                          className="w-10 h-10 rounded-xl object-cover border border-white/20 shrink-0"
                        />
                        <div className="min-w-0">
                          <span className="text-[10px] uppercase tracking-wider text-[#3B82F6] font-medium block">Mi Billetera</span>
                          <span className="text-sm font-semibold text-white truncate block">{d.wallet.ownerName}</span>
                        </div>
                      </div>
                      <span className="text-[10px] text-[#71717A] tracking-widest shrink-0">•••• WALLET</span>
                    </div>
                    <div className="relative z-10 mt-4 flex items-end justify-between gap-2">
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-[#A1A1AA] block">Deuda Principal</span>
                        <span className="text-2xl font-semibold text-white tabular-nums">{fmtMoney(d.wallet.currentCashDebt)}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] uppercase tracking-wider text-amber-300/70 block">Crédito Ref.</span>
                        <span className="text-sm font-semibold text-amber-400 tabular-nums">{fmtMoney(d.wallet.currentCreditDebt)}</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="col-span-12 lg:col-span-4 rounded-2xl bg-white/[0.03] border border-white/[0.08] p-5 flex flex-col justify-center">
                    <span className="text-[11px] uppercase tracking-wider text-[#A1A1AA]">Capital Total</span>
                    <div className="mt-1"><MoneyDisplay value={d.total} size="lg" /></div>
                  </div>
                )}
              </div>

              {/* Row 1: 4 Equal KPI Cards */}
              <div className="grid grid-cols-4 gap-4">
                {/* 1. Capital Total Disponible */}
                <div className="rounded-xl bg-[#141418] border border-white/[0.07] p-5 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#A1A1AA]">
                      Capital total disponible
                    </span>
                  </div>
                  <MoneyDisplay value={d.total} size="lg" />
                  <p className="text-[12px] text-[#A1A1AA] mt-3 pt-3 border-t border-white/[0.06] tabular-nums">
                    Efectivo {fmtMoney(d.cash)} · Yape {fmtMoney(d.yape)}
                  </p>
                </div>

                {/* 2. Ventas del periodo */}
                <div className="rounded-xl bg-[#141418] border border-white/[0.07] p-5 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#A1A1AA]">
                      Ventas · {rangeLabel}
                    </span>
                    {p.changePct !== null && (
                      <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full tabular-nums ${
                        p.changePct >= 0 ? "bg-[#34D399]/10 text-[#34D399]" : "bg-[#F87171]/10 text-[#F87171]"
                      }`}>
                        {p.changePct >= 0 ? "+" : ""}{p.changePct.toFixed(1)}%
                      </span>
                    )}
                  </div>
                  <MoneyDisplay value={p.salesTotal} size="lg" />
                  <p className="text-[12px] text-[#A1A1AA] mt-3 pt-3 border-t border-white/[0.06] tabular-nums">
                    Mes {fmtMoney(d.overview?.monthSales ?? 0)} · Año {fmtMoney(d.overview?.yearSales ?? 0)}
                  </p>
                </div>

                {/* 3. Por Cobrar */}
                <div className="rounded-xl bg-[#141418] border border-white/[0.07] p-5 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#A1A1AA]">
                      Por cobrar
                    </span>
                  </div>
                  <MoneyDisplay value={d.receivable} size="lg" tone={d.receivable > 0 ? "amber" : "muted"} />
                  <p className="text-[12px] text-[#A1A1AA] mt-3 pt-3 border-t border-white/[0.06]">
                    Deuda de clientes
                  </p>
                </div>

                {/* 4. Flujo Neto */}
                <div className="rounded-xl bg-[#141418] border border-white/[0.07] p-5 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#A1A1AA]">
                      Flujo neto
                    </span>
                    {(p.salesTotal + p.ingresos) > 0 && (
                      <span className="text-[11px] font-medium text-[#A1A1AA] tabular-nums">
                        Margen {p.margen.toFixed(1)}%
                      </span>
                    )}
                  </div>
                  <MoneyDisplay
                    value={p.neto}
                    size="lg"
                    tone={p.neto > 0 ? "positive" : p.neto < 0 ? "negative" : "default"}
                  />
                  <p className="text-[12px] text-[#A1A1AA] mt-3 pt-3 border-t border-white/[0.06] tabular-nums">
                    Neto del período · Prom. {fmtMoney(p.avgDaily)}/día
                  </p>
                </div>
              </div>

              {/* Row 2: Chart (8 cols) + Payment Methods & Flow (4 cols) */}
              <div className="grid grid-cols-12 gap-4">
                <div className="col-span-8 rounded-xl bg-[#141418] border border-white/[0.07] p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                    <div>
                      <h2 className="text-[14px] font-semibold text-white">Evolución anual · ingresos, gastos y neto</h2>
                      <p className="text-[12px] text-[#71717A] mt-0.5 tabular-nums">
                        {lastUpdate ? `Actualizado ${fmtTime(lastUpdate.toISOString())}` : "En tiempo real"}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <SeriesChip label="Ventas" color={ACCENT} active={seriesVisible.venta} onClick={() => toggleSeries("venta")} />
                      <SeriesChip label="Neto" color={EMERALD} active={seriesVisible.neto} onClick={() => toggleSeries("neto")} />
                      <SeriesChip label="Gastos" color={CORAL} active={seriesVisible.gastos} onClick={() => toggleSeries("gastos")} />
                    </div>
                  </div>
                  <div className="h-[270px]">
                    <ChartCanvas chartData={chartData} avgDaily={p.avgDaily} visible={seriesVisible} />
                  </div>
                </div>

                {/* Methods & Flow Breakdown */}
                <div className="col-span-4 rounded-xl bg-[#141418] border border-white/[0.07] p-6 flex flex-col justify-between space-y-6">
                  <div>
                    <h2 className="text-[14px] font-semibold text-white mb-4">Ventas por método de pago</h2>
                    <div className="space-y-3.5">
                      <BarRow label="Efectivo" amount={d.methods.efectivo} pct={efecPct} color="#E4E4E7" />
                      <BarRow label="Yape" amount={d.methods.yape} pct={yapePct} color={ACCENT} />
                      <BarRow label="Fiado / Por cobrar" amount={d.methods.fiado} pct={fiadoPct} color="#71717A" />
                    </div>
                  </div>

                  <div className="pt-5 border-t border-white/[0.06]">
                    <h2 className="text-[14px] font-semibold text-white mb-4">Rentabilidad y flujo</h2>
                    <div className="space-y-3">
                      <FlowBar label="Ingresos / Ventas" value={p.salesTotal + p.ingresos} max={Math.max(p.salesTotal + p.ingresos, 1)} color={EMERALD} />
                      <FlowBar label="Gastos operativos" value={p.gastos} max={Math.max(p.salesTotal + p.ingresos, 1)} color={CORAL} />
                      <FlowBar label="Retiros personales" value={p.retiros} max={Math.max(p.salesTotal + p.ingresos, 1)} color="#71717A" />
                    </div>
                    {((p.yapeToCash || 0) > 0 || (p.cashToYape || 0) > 0) && (
                      <div className="mt-4 pt-3 border-t border-white/[0.06] flex items-center justify-between text-[12px] tabular-nums">
                        <span className="text-[#A1A1AA]">Transferencias</span>
                        <span className="text-[#38BDF8] font-medium">
                          {(p.yapeToCash || 0) > 0 ? `Yape→Efec ${fmtMoney(p.yapeToCash || 0)}` : ""}
                          {(p.yapeToCash || 0) > 0 && (p.cashToYape || 0) > 0 ? " · " : ""}
                          {(p.cashToYape || 0) > 0 ? `Efec→Yape ${fmtMoney(p.cashToYape || 0)}` : ""}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Row 3: Daily History (6 cols) + Recent Movements (6 cols) */}
              <div className="grid grid-cols-12 gap-4">
                <div className="col-span-6 rounded-xl bg-[#141418] border border-white/[0.07] p-6">
                  <h2 className="text-[14px] font-semibold text-white mb-4">Historial de ventas por día</h2>
                  <DailyTable daily={d.daily} />
                </div>
                <div className="col-span-6 rounded-xl bg-[#141418] border border-white/[0.07] p-6">
                  <h2 className="text-[14px] font-semibold text-white mb-4">Últimos movimientos</h2>
                  <MovementsList movements={d.movements} />
                </div>
              </div>
            </>
          )}
        </div>

        {/* ================= MOBILE VIEW (< 768px) ================= */}
        <div className="md:hidden space-y-4">
          {mobileNav === "usuarios" && isAdmin ? (
            <TeamPanel
              users={users}
              loading={usersLoading}
              userForm={userForm}
              setUserForm={setUserForm}
              createUser={createUser}
              creatingUser={creatingUser}
              deleteUser={deleteUser}
              userMsg={userMsg}
              currentEmail={d.user?.email}
            />
          ) : mobileNav === "movimientos" ? (
            <div className="rounded-xl bg-[#141418] border border-white/[0.07] p-4">
              <h2 className="text-[14px] font-semibold text-white mb-3">Últimos movimientos</h2>
              <MovementsList movements={d.movements} limit={20} />
            </div>
          ) : (
            <>
              {d.wallet && (
                <div className="wallet-smoke relative overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-[#1E222B] via-[#12141A] to-[#08090C] p-4 shadow-xl">
                  <div className="relative z-10 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={d.wallet.avatarUrl || "/images/kakaktito.jpg"}
                        alt={d.wallet.ownerName}
                        className="w-9 h-9 rounded-xl object-cover border border-white/20 shrink-0"
                      />
                      <div className="min-w-0">
                        <span className="text-[10px] uppercase tracking-wider text-[#3B82F6] font-medium block">Mi Billetera</span>
                        <span className="text-xs font-semibold text-white truncate block">{d.wallet.ownerName}</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-[10px] text-[#A1A1AA] block">Deuda Principal</span>
                      <span className="text-base font-semibold text-white tabular-nums">{fmtMoney(d.wallet.currentCashDebt)}</span>
                    </div>
                  </div>
                  <div className="relative z-10 mt-2.5 pt-2 border-t border-white/[0.08] flex justify-between text-[11px]">
                    <span className="text-[#A1A1AA]">Crédito comparativo:</span>
                    <span className="text-amber-400 font-medium tabular-nums">{fmtMoney(d.wallet.currentCreditDebt)}</span>
                  </div>
                </div>
              )}

              {/* Tarjetas Wallet móviles (Efectivo + Yape + Por cobrar) */}
              <div className="grid grid-cols-3 gap-2">
                <div className="wallet-smoke wallet-smoke-green relative overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-emerald-500/20 via-[#16181D] to-[#0B0C10] p-3 shadow-lg min-w-0">
                  <span className="relative z-10 text-[9px] uppercase tracking-wider text-[#34D399] font-medium block">Efectivo</span>
                  <span className="relative z-10 mt-1 text-sm font-semibold text-white tabular-nums block truncate">{fmtMoney(d.cash)}</span>
                </div>
                <div className="wallet-smoke relative overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-[#3B82F6]/25 via-[#151824] to-[#0B0C10] p-3 shadow-lg min-w-0">
                  <span className="relative z-10 text-[9px] uppercase tracking-wider text-[#3B82F6] font-medium block">Yape</span>
                  <span className="relative z-10 mt-1 text-sm font-semibold text-white tabular-nums block truncate">{fmtMoney(d.yape)}</span>
                </div>
                <div className="wallet-smoke wallet-smoke-amber relative overflow-hidden rounded-2xl border border-amber-400/20 bg-gradient-to-br from-amber-500/20 via-[#1B1610] to-[#0B0907] p-3 shadow-lg min-w-0">
                  <span className="relative z-10 text-[9px] uppercase tracking-wider text-amber-400 font-medium block">Por cobrar</span>
                  <span className="relative z-10 mt-1 text-sm font-semibold text-amber-400 tabular-nums block truncate">{fmtMoney(d.receivable)}</span>
                </div>
              </div>

              {/* Top wide card: Capital Total Disponible */}
              <div className="rounded-xl bg-[#141418] border border-white/[0.07] p-4">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#A1A1AA]">
                    Capital total disponible
                  </span>
                  <span className="text-[11px] text-[#71717A] tabular-nums">
                    Año: {fmtMoney(d.overview?.yearSales ?? 0)}
                  </span>
                </div>
                <MoneyDisplay value={d.total} size="hero" />
                <div className="mt-2.5 pt-2.5 border-t border-white/[0.06] flex items-center justify-between text-[11px] text-[#A1A1AA] tabular-nums">
                  <span>Mes: {fmtMoney(d.overview?.monthSales ?? 0)}</span>
                  <span>Flujo neto ({rangeLabel}): <strong className={p.neto >= 0 ? "text-[#34D399]" : "text-[#F87171]"}>{fmtMoney(p.neto)}</strong></span>
                </div>
              </div>

              {/* 2x2 Compact Grid */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-[10px] bg-[#141418] border border-white/[0.07] p-3">
                  <p className="text-[10px] uppercase tracking-wider text-[#A1A1AA] mb-1">Efectivo</p>
                  <MoneyDisplay value={d.cash} size="sm" />
                </div>
                <div className="rounded-[10px] bg-[#141418] border border-white/[0.07] p-3">
                  <p className="text-[10px] uppercase tracking-wider text-[#A1A1AA] mb-1">Yape</p>
                  <MoneyDisplay value={d.yape} size="sm" />
                </div>
                <div className="rounded-[10px] bg-[#141418] border border-white/[0.07] p-3">
                  <p className="text-[10px] uppercase tracking-wider text-[#A1A1AA] mb-1">Por cobrar</p>
                  <MoneyDisplay value={d.receivable} size="sm" tone={d.receivable > 0 ? "amber" : "muted"} />
                </div>
                <div className="rounded-[10px] bg-[#141418] border border-white/[0.07] p-3">
                  <p className="text-[10px] uppercase tracking-wider text-[#A1A1AA] mb-1">Ventas hoy</p>
                  <MoneyDisplay value={d.overview?.todaySales ?? 0} size="sm" tone="positive" />
                </div>
              </div>

              {/* Mobile Chart */}
              <div className="rounded-xl bg-[#141418] border border-white/[0.07] p-4">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h2 className="text-[13px] font-semibold text-white">Evolución del año</h2>
                  <div className="flex items-center gap-1">
                    <SeriesChip label="Ventas" color={ACCENT} active={seriesVisible.venta} onClick={() => toggleSeries("venta")} compact />
                    <SeriesChip label="Neto" color={EMERALD} active={seriesVisible.neto} onClick={() => toggleSeries("neto")} compact />
                    <SeriesChip label="Gastos" color={CORAL} active={seriesVisible.gastos} onClick={() => toggleSeries("gastos")} compact />
                  </div>
                </div>
                <div className="h-[210px]">
                  <ChartCanvas chartData={chartData} avgDaily={p.avgDaily} visible={seriesVisible} />
                </div>
              </div>

              {/* Mobile Tabbed Section (Movimientos | Métodos | Historial) */}
              <div className="rounded-xl bg-[#141418] border border-white/[0.07] p-4">
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#0B0B0D] border border-white/[0.06] p-1 mb-4">
                  {(
                    [
                      ["movimientos", "Movimientos"],
                      ["metodos", "Métodos"],
                      ["historial", "Historial"],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      onClick={() => setMobileTab(key)}
                      className={`py-1.5 text-[12px] font-medium rounded-md transition ${
                        mobileTab === key ? "bg-[#1E1E24] text-white border border-white/10" : "text-[#A1A1AA]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {mobileTab === "movimientos" && <MovementsList movements={d.movements} limit={10} />}
                {mobileTab === "metodos" && (
                  <div className="space-y-4">
                    <div className="space-y-3">
                      <BarRow label="Efectivo" amount={d.methods.efectivo} pct={efecPct} color="#E4E4E7" />
                      <BarRow label="Yape" amount={d.methods.yape} pct={yapePct} color={ACCENT} />
                      <BarRow label="Fiado / Por cobrar" amount={d.methods.fiado} pct={fiadoPct} color="#71717A" />
                    </div>
                    <div className="pt-3 border-t border-white/[0.06] space-y-2.5">
                      <FlowBar label="Ingresos / Ventas" value={p.salesTotal + p.ingresos} max={Math.max(p.salesTotal + p.ingresos, 1)} color={EMERALD} />
                      <FlowBar label="Gastos operativos" value={p.gastos} max={Math.max(p.salesTotal + p.ingresos, 1)} color={CORAL} />
                      <FlowBar label="Retiros personales" value={p.retiros} max={Math.max(p.salesTotal + p.ingresos, 1)} color="#71717A" />
                    </div>
                  </div>
                )}
                {mobileTab === "historial" && <DailyTable daily={d.daily} mobileCompact />}
              </div>

              {isEmpty && (
                <p className="text-center text-[12px] text-[#71717A] py-2">
                  Sin ventas registradas en este período.
                </p>
              )}
            </>
          )}
        </div>
      </main>

      {/* Fixed iOS Bottom Navigation Bar (Mobile < 768px) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-white/[0.08] bg-[rgba(20,20,24,0.86)] backdrop-blur-md">
        <div className={`grid ${isAdmin ? "grid-cols-3" : "grid-cols-2"} max-w-md mx-auto`}>
          <button
            onClick={() => setMobileNav("resumen")}
            className={`min-h-[52px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${
              mobileNav === "resumen" ? "text-[#3B82F6]" : "text-[#A1A1AA]"
            }`}
          >
            <LayoutGrid className="h-5 w-5" strokeWidth={1.8} />
            <span>Resumen</span>
          </button>
          <button
            onClick={() => setMobileNav("movimientos")}
            className={`min-h-[52px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${
              mobileNav === "movimientos" ? "text-[#3B82F6]" : "text-[#A1A1AA]"
            }`}
          >
            <ListFilter className="h-5 w-5" strokeWidth={1.8} />
            <span>Movimientos</span>
          </button>
          {isAdmin && (
            <button
              onClick={() => setMobileNav("usuarios")}
              className={`min-h-[52px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${
                mobileNav === "usuarios" ? "text-[#3B82F6]" : "text-[#A1A1AA]"
              }`}
            >
              <Users className="h-5 w-5" strokeWidth={1.8} />
              <span>Usuarios</span>
            </button>
          )}
        </div>
      </nav>
    </div>
  )
}

function SeriesChip({
  label,
  color,
  active,
  onClick,
  compact = false,
}: {
  label: string
  color: string
  active: boolean
  onClick: () => void
  compact?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full border transition ${
        compact ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-1 text-[11px]"
      } font-medium ${
        active
          ? "border-white/15 bg-white/[0.06] text-white"
          : "border-white/[0.05] bg-transparent text-[#71717A] opacity-60"
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
      <span>{label}</span>
    </button>
  )
}

function ChartCanvas({
  chartData,
  avgDaily,
  visible,
}: {
  chartData: any[]
  avgDaily: number
  visible: { venta: boolean; neto: boolean; gastos: boolean }
}) {
  if (chartData.length === 0) {
    return (
      <div className="h-full flex items-center justify-center text-center">
        <p className="text-[13px] text-[#71717A]">Sin movimientos en este período</p>
      </div>
    )
  }
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="appleBlue" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={ACCENT} stopOpacity={0.18} />
            <stop offset="100%" stopColor={ACCENT} stopOpacity={0} />
          </linearGradient>
          <linearGradient id="appleGreen" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={EMERALD} stopOpacity={0.14} />
            <stop offset="100%" stopColor={EMERALD} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="name" tick={{ fill: "#71717A", fontSize: 11 }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fill: "#71717A", fontSize: 11 }} axisLine={false} tickLine={false} width={46} tickFormatter={(v) => `S/${v}`} />
        {avgDaily > 0 && <ReferenceLine y={avgDaily} stroke="rgba(255,255,255,0.14)" strokeDasharray="4 4" />}
        <Tooltip content={<AppleTooltip />} cursor={{ stroke: "rgba(255,255,255,0.12)" }} />
        {visible.venta && (
          <Area type="monotone" dataKey="venta" stroke={ACCENT} strokeWidth={2} fill="url(#appleBlue)" activeDot={{ r: 4, fill: ACCENT, stroke: "#141418", strokeWidth: 2 }} />
        )}
        {visible.neto && (
          <Area type="monotone" dataKey="neto" stroke={EMERALD} strokeWidth={2} fill="url(#appleGreen)" activeDot={{ r: 4, fill: EMERALD, stroke: "#141418", strokeWidth: 2 }} />
        )}
        {visible.gastos && (
          <Area type="monotone" dataKey="gastos" stroke={CORAL} strokeWidth={1.75} fill="transparent" activeDot={{ r: 4, fill: CORAL, stroke: "#141418", strokeWidth: 2 }} />
        )}
      </AreaChart>
    </ResponsiveContainer>
  )
}

function BarRow({ label, amount, pct, color }: { label: string; amount: number; pct: number; color: string }) {
  return (
    <div>
      <div className="flex items-center justify-between text-[12px] mb-1.5 tabular-nums">
        <span className="text-[#D4D4D8] font-medium">{label}</span>
        <span className="text-[#A1A1AA]">
          <strong className="text-white font-medium">{fmtMoney(amount)}</strong> · {pct}%
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
        <div className="h-full rounded-full transition-all duration-300" style={{ width: `${Math.min(100, pct)}%`, background: color }} />
      </div>
    </div>
  )
}

function FlowBar({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((Math.abs(value) / max) * 100)) : 0
  return (
    <div>
      <div className="flex items-center justify-between text-[12px] mb-1.5 tabular-nums">
        <span className="text-[#A1A1AA]">{label}</span>
        <span className="text-white font-medium">{fmtMoney(value)}</span>
      </div>
      <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
        <div className="h-full rounded-full transition-all duration-300" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  )
}

function DailyTable({ daily, mobileCompact = false }: { daily: DailyBucket[]; mobileCompact?: boolean }) {
  if (daily.length === 0) {
    return <p className="text-[13px] text-[#71717A] py-8 text-center">Sin ventas en este período</p>
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="text-[11px] uppercase tracking-wider text-[#71717A] border-b border-white/[0.06]">
            <th className="text-left font-medium py-2.5 pr-2">Fecha</th>
            <th className="text-right font-medium py-2.5 px-2">Venta</th>
            {!mobileCompact && (
              <>
                <th className="text-right font-medium py-2.5 px-2">Efec / Yape</th>
                <th className="text-right font-medium py-2.5 px-2">Gastos</th>
              </>
            )}
            <th className="text-right font-medium py-2.5 pl-2">Neto</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.06]">
          {daily.map((b) => (
            <tr key={b.date} className="hover:bg-white/[0.02] transition">
              <td className="py-2.5 pr-2 text-[#F5F5F7] tabular-nums">{fmtShortDate(b.date)}</td>
              <td className="py-2.5 px-2 text-right tabular-nums font-medium text-white">{fmtMoney(b.total)}</td>
              {!mobileCompact && (
                <>
                  <td className="py-2.5 px-2 text-right tabular-nums text-[#A1A1AA]">
                    {fmtMoney(b.cash)} / {fmtMoney(b.yape)}
                  </td>
                  <td className="py-2.5 px-2 text-right tabular-nums text-[#A1A1AA]">{fmtMoney(b.gastos)}</td>
                </>
              )}
              <td className={`py-2.5 pl-2 text-right tabular-nums font-medium ${b.neto >= 0 ? "text-[#34D399]" : "text-[#F87171]"}`}>
                {fmtMoney(b.neto)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function MovementsList({ movements, limit = 12 }: { movements: any[]; limit?: number }) {
  if (movements.length === 0) {
    return <p className="text-[13px] text-[#71717A] py-8 text-center">Sin movimientos registrados</p>
  }
  return (
    <div className="divide-y divide-white/[0.06]">
      {movements.slice(0, limit).map((m: any) => {
        const amt = Number(m.amount)
        const isTransfer = m.type === "TRANSFER_IN" || m.type === "TRANSFER_OUT"
        const isNeg = amt < 0 || m.type === "EXPENSE" || m.type === "WITHDRAWAL" || m.type === "TRANSFER_OUT"
        const methodLabel = m.method === "YAPE" ? "Yape" : m.method === "CASH" ? "Efectivo" : m.method === "OTHER" ? "Crédito" : m.method || ""

        return (
          <div key={m.id} className="flex items-center gap-3 py-3 first:pt-1 last:pb-1">
            <div className={`h-9 w-9 rounded-[10px] bg-white/[0.05] flex items-center justify-center flex-shrink-0 ${
              isTransfer ? "text-[#38BDF8]" : isNeg ? "text-[#F87171]" : "text-[#34D399]"
            }`}>
              {isTransfer ? <ArrowLeftRight className="h-4 w-4" /> : isNeg ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownLeft className="h-4 w-4" />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-[13px] font-medium text-[#F5F5F7] truncate">{m.category || m.type}</p>
                {methodLabel && (
                  <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-white/[0.06] text-[#A1A1AA] flex-shrink-0">
                    {methodLabel}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#71717A] truncate tabular-nums">
                {m.description || fmtTime(m.created_at || m.date)}
              </p>
            </div>
            <span className={`text-[13px] font-semibold tabular-nums whitespace-nowrap ${
              isTransfer ? "text-[#38BDF8]" : isNeg ? "text-[#F87171]" : "text-[#34D399]"
            }`}>
              {isNeg ? "-" : "+"}{fmtMoney(Math.abs(amt))}
            </span>
          </div>
        )
      })}
    </div>
  )
}

function TeamPanel({
  users,
  loading,
  userForm,
  setUserForm,
  createUser,
  creatingUser,
  deleteUser,
  userMsg,
  currentEmail,
}: any) {
  return (
    <div className="rounded-xl bg-[#141418] border border-white/[0.07] p-5 sm:p-6">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h2 className="text-[15px] font-semibold text-white">Equipo y accesos</h2>
          <p className="text-[12px] text-[#71717A] mt-0.5">Gestiona quién puede ingresar al monitor web.</p>
        </div>
        <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-white/[0.05] text-[#A1A1AA]">Solo administrador</span>
      </div>

      <form onSubmit={createUser} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mb-5">
        <input
          value={userForm.name}
          onChange={(e) => setUserForm((f: any) => ({ ...f, name: e.target.value }))}
          placeholder="Nombre"
          required
          className="h-10 rounded-lg bg-[#0B0B0D] border border-white/[0.08] px-3 text-[13px] text-white outline-none focus:border-[#3B82F6]"
        />
        <input
          value={userForm.email}
          onChange={(e) => setUserForm((f: any) => ({ ...f, email: e.target.value }))}
          placeholder="Correo"
          type="email"
          required
          className="h-10 rounded-lg bg-[#0B0B0D] border border-white/[0.08] px-3 text-[13px] text-white outline-none focus:border-[#3B82F6]"
        />
        <input
          value={userForm.password}
          onChange={(e) => setUserForm((f: any) => ({ ...f, password: e.target.value }))}
          placeholder="Contraseña (mín. 8)"
          type="password"
          minLength={8}
          required
          className="h-10 rounded-lg bg-[#0B0B0D] border border-white/[0.08] px-3 text-[13px] text-white outline-none focus:border-[#3B82F6]"
        />
        <select
          value={userForm.role}
          onChange={(e) => setUserForm((f: any) => ({ ...f, role: e.target.value }))}
          className="h-10 rounded-lg bg-[#0B0B0D] border border-white/[0.08] px-3 text-[13px] text-white outline-none focus:border-[#3B82F6]"
        >
          <option value="OPERATOR">Operador</option>
          <option value="ADMIN">Administrador</option>
        </select>
        <button
          type="submit"
          disabled={creatingUser}
          className="h-10 rounded-lg bg-[#3B82F6] text-[13px] font-medium text-white hover:bg-[#2563EB] disabled:opacity-60 transition"
        >
          {creatingUser ? "Creando…" : "Crear usuario"}
        </button>
      </form>

      {userMsg?.error && <p className="text-[12px] text-[#F87171] mb-3">{userMsg.error}</p>}
      {userMsg?.ok && <p className="text-[12px] text-[#34D399] mb-3">{userMsg.ok}</p>}

      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="text-[11px] uppercase tracking-wider text-[#71717A] border-b border-white/[0.06]">
              <th className="text-left font-medium py-2.5 pr-3">Nombre</th>
              <th className="text-left font-medium py-2.5 pr-3">Correo</th>
              <th className="text-left font-medium py-2.5 pr-3">Rol</th>
              <th className="text-left font-medium py-2.5 pr-3">Estado</th>
              <th className="text-right font-medium py-2.5">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {loading && users.length === 0 ? (
              <tr><td colSpan={5} className="py-6 text-center text-[#71717A]">Cargando usuarios…</td></tr>
            ) : users.length === 0 ? (
              <tr><td colSpan={5} className="py-6 text-center text-[#71717A]">Sin usuarios</td></tr>
            ) : (
              users.map((u: any) => (
                <tr key={u.id} className="hover:bg-white/[0.02]">
                  <td className="py-3 pr-3 font-medium text-white">{u.name}</td>
                  <td className="py-3 pr-3 text-[#A1A1AA]">{u.email}</td>
                  <td className="py-3 pr-3">
                    <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                      u.role === "ADMIN" ? "bg-[#3B82F6]/15 text-[#60A5FA]" : "bg-white/[0.06] text-[#A1A1AA]"
                    }`}>
                      {u.role === "ADMIN" ? "Admin" : "Operador"}
                    </span>
                  </td>
                  <td className="py-3 pr-3 text-[12px] text-[#A1A1AA]">{u.active ? "Activo" : "Inactivo"}</td>
                  <td className="py-3 text-right">
                    {u.email !== currentEmail ? (
                      <button onClick={() => deleteUser(u.id)} className="text-[12px] text-[#F87171] hover:underline">
                        Eliminar
                      </button>
                    ) : (
                      <span className="text-[11px] text-[#71717A]">Tú</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
