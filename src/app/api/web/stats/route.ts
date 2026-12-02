// src/app/api/web/stats/route.ts
import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { db } from "@/lib/db"
import { getSupabase } from "@/lib/supabase"
import { money } from "@/lib/format"
import { startOfDayTz, endOfDayTz, dayKey, fmtDate } from "@/lib/format"
import { getOrInitPersonalWallet, computePersonalWalletSummary } from "@/lib/personal-wallet"
import { toZonedTime } from "date-fns-tz"
import { addDays, startOfMonth, endOfMonth, startOfYear, endOfYear, subMonths, subYears } from "date-fns"

export const dynamic = "force-dynamic"

type Range = "today" | "7d" | "month" | "year" | "all"
const VALID: Range[] = ["today", "7d", "month", "year", "all"]

function num(v: any) { return Number(v ?? 0) }

function limaNow() {
  const rawTz = (process.env.APP_TZ || process.env.TZ || "").trim()
  const tz = rawTz && !rawTz.startsWith(":") && rawTz !== "UTC" ? rawTz : "America/Lima"
  return toZonedTime(new Date(), tz)
}

function rangeBounds(range: Range): { start: Date; end: Date; prevStart: Date | null; prevEnd: Date | null } {
  const now = new Date()
  const tzNow = limaNow()
  const y = tzNow.getFullYear(), m = tzNow.getMonth(), d = tzNow.getDate()

  if (range === "today") {
    return { start: startOfDayTz(now), end: endOfDayTz(now), prevStart: startOfDayTz(addDays(now, -1)), prevEnd: endOfDayTz(addDays(now, -1)) }
  }
  if (range === "7d") {
    const s = startOfDayTz(addDays(now, -6))
    const pEnd = endOfDayTz(addDays(now, -7))
    const pStart = startOfDayTz(addDays(now, -13))
    return { start: s, end: endOfDayTz(now), prevStart: pStart, prevEnd: pEnd }
  }
  if (range === "month") {
    const first = new Date(y, m, 1)
    const last = endOfMonth(first)
    const pFirst = subMonths(first, 1)
    const pLast = endOfMonth(pFirst)
    return { start: startOfDayTz(first), end: endOfDayTz(last), prevStart: startOfDayTz(pFirst), prevEnd: endOfDayTz(pLast) }
  }
  if (range === "year") {
    const first = new Date(y, 0, 1)
    const last = new Date(y, 11, 31)
    const pFirst = subYears(first, 1)
    const pLast = subYears(last, 1)
    return { start: startOfDayTz(first), end: endOfDayTz(last), prevStart: startOfDayTz(pFirst), prevEnd: endOfDayTz(pLast) }
  }
  // all
  return { start: new Date(0), end: endOfDayTz(now), prevStart: null, prevEnd: null }
}

function inRange(dateStr: string, start: Date, end: Date): boolean {
  const d = new Date(dateStr)
  return d >= start && d <= end
}

// ---------- Cloud (Supabase) path ----------
async function cloudData(range: Range) {
  const sb = getSupabase()!
  const [accRes, shiftsRes, movsRes, salesRes] = await Promise.all([
    sb.from("accounts").select("*").eq("active", true),
    sb.from("shifts").select("*").order("date", { ascending: false }),
    sb.from("movements").select("*").order("created_at", { ascending: false }),
    sb.from("sale_summaries").select("*").order("created_at", { ascending: false }),
  ])
  const accounts = accRes.data || []
  const shifts = shiftsRes.data || []
  const movements = movsRes.data || []
  const sales = salesRes.data || []

  const cash = accounts.find((a: any) => a.type === "CASH")?.balance ?? 0
  const yape = accounts.find((a: any) => a.type === "YAPE")?.balance ?? 0
  const openShift = shifts.find((s: any) => s.status === "OPEN")

  const { start, end, prevStart, prevEnd } = rangeBounds(range)

  // period sales
  const periodSales = sales.filter((s: any) => inRange(s.date, start, end))
  const prevSales = prevStart && prevEnd ? sales.filter((s: any) => inRange(s.date, prevStart, prevEnd)) : []

  const salesTotal = periodSales.reduce((a: number, s: any) => a + num(s.total_sales ?? s.totalSales), 0)
  const cashSales = periodSales.reduce((a: number, s: any) => a + num(s.cash_sales ?? s.cashSales), 0)
  const yapeSales = periodSales.reduce((a: number, s: any) => a + num(s.yape_sales ?? s.yapeSales), 0)
  const creditSales = periodSales.reduce((a: number, s: any) => a + num(s.credit_sales ?? s.creditSales), 0)
  const otherSales = periodSales.reduce((a: number, s: any) => a + num(s.other_sales ?? s.otherSales), 0)
  const prevSalesTotal = prevSales.reduce((a: number, s: any) => a + num(s.total_sales ?? s.totalSales), 0)

  // period movements (gastos/retiros/ingresos/transferencias)
  const periodMovs = movements.filter((m: any) => m.status === "VALID" && inRange(m.date, start, end))
  const gastos = periodMovs.filter((m: any) => m.type === "EXPENSE").reduce((a: number, m: any) => a + num(m.amount), 0)
  const retiros = periodMovs.filter((m: any) => m.type === "WITHDRAWAL").reduce((a: number, m: any) => a + num(m.amount), 0)
  const ingresos = periodMovs.filter((m: any) => m.type === "INCOME").reduce((a: number, m: any) => a + num(m.amount), 0)
  const transfers = periodMovs.filter((m: any) => m.type === "TRANSFER_IN").reduce((a: number, m: any) => a + num(m.amount), 0)
  const yapeToCash = periodMovs.filter((m: any) => m.type === "TRANSFER_IN" && m.method === "CASH").reduce((a: number, m: any) => a + num(m.amount), 0)
  const cashToYape = periodMovs.filter((m: any) => m.type === "TRANSFER_IN" && m.method === "YAPE").reduce((a: number, m: any) => a + num(m.amount), 0)
  const neto = salesTotal + ingresos - gastos - retiros

  // daily buckets
  const dayMap = new Map<string, { total: number; cash: number; yape: number; credit: number; gastos: number; retiros: number; ingresos: number; transfers: number; yapeToCash: number; cashToYape: number }>()
  const emptyBucket = () => ({ total: 0, cash: 0, yape: 0, credit: 0, gastos: 0, retiros: 0, ingresos: 0, transfers: 0, yapeToCash: 0, cashToYape: 0 })
  for (const s of periodSales) {
    const key = dayKey(new Date(s.date))
    const b = dayMap.get(key) || emptyBucket()
    b.total += num(s.total_sales ?? s.totalSales)
    b.cash += num(s.cash_sales ?? s.cashSales)
    b.yape += num(s.yape_sales ?? s.yapeSales)
    b.credit += num(s.credit_sales ?? s.creditSales)
    dayMap.set(key, b)
  }
  for (const m of periodMovs) {
    const key = dayKey(new Date(m.date))
    const b = dayMap.get(key) || emptyBucket()
    if (m.type === "EXPENSE") b.gastos += num(m.amount)
    if (m.type === "WITHDRAWAL") b.retiros += num(m.amount)
    if (m.type === "INCOME") b.ingresos += num(m.amount)
    if (m.type === "TRANSFER_IN") {
      b.transfers += num(m.amount)
      if (m.method === "CASH") b.yapeToCash += num(m.amount)
      if (m.method === "YAPE") b.cashToYape += num(m.amount)
    }
    dayMap.set(key, b)
  }

  const daily = Array.from(dayMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, b]) => ({
      date: key,
      label: fmtDate(key, "dd MMM"),
      total: b.total,
      cash: b.cash,
      yape: b.yape,
      credit: b.credit,
      gastos: b.gastos,
      retiros: b.retiros,
      ingresos: b.ingresos,
      transfers: b.transfers,
      yapeToCash: b.yapeToCash,
      cashToYape: b.cashToYape,
      neto: b.total + b.ingresos - b.gastos - b.retiros,
    }))

  const daysCount = daily.length || (range === "today" ? 1 : 0)
  const avgDaily = daysCount > 0 ? salesTotal / daysCount : 0
  let bestDay: { date: string; amount: number } | null = null
  for (const d of daily) {
    if (!bestDay || d.total > bestDay.amount) bestDay = { date: d.date, amount: d.total }
  }
  if (!bestDay && range === "today") bestDay = { date: dayKey(new Date()), amount: salesTotal }

  const totalIn = salesTotal + ingresos
  const margen = totalIn > 0 ? Math.min(100, (neto / totalIn) * 100) : 0
  const changePct = prevSalesTotal > 0 ? ((salesTotal - prevSalesTotal) / prevSalesTotal) * 100 : (salesTotal > 0 ? null : null)

  const bToday = rangeBounds("today")
  const bMonth = rangeBounds("month")
  const bYear = rangeBounds("year")
  const todaySales = sales.filter((s: any) => inRange(s.date, bToday.start, bToday.end)).reduce((a: number, s: any) => a + num(s.total_sales ?? s.totalSales), 0)
  const monthSales = sales.filter((s: any) => inRange(s.date, bMonth.start, bMonth.end)).reduce((a: number, s: any) => a + num(s.total_sales ?? s.totalSales), 0)
  const yearSales = sales.filter((s: any) => inRange(s.date, bYear.start, bYear.end)).reduce((a: number, s: any) => a + num(s.total_sales ?? s.totalSales), 0)

  const yearMap = new Map<string, ReturnType<typeof emptyBucket>>()
  for (const s of sales.filter((x: any) => inRange(x.date, bYear.start, bYear.end))) {
    const key = dayKey(new Date(s.date))
    const b = yearMap.get(key) || emptyBucket()
    b.total += num(s.total_sales ?? s.totalSales)
    b.cash += num(s.cash_sales ?? s.cashSales)
    b.yape += num(s.yape_sales ?? s.yapeSales)
    b.credit += num(s.credit_sales ?? s.creditSales)
    yearMap.set(key, b)
  }
  for (const m of movements.filter((x: any) => x.status === "VALID" && inRange(x.date, bYear.start, bYear.end))) {
    const key = dayKey(new Date(m.date))
    const b = yearMap.get(key) || emptyBucket()
    if (m.type === "EXPENSE") b.gastos += num(m.amount)
    if (m.type === "WITHDRAWAL") b.retiros += num(m.amount)
    if (m.type === "INCOME") b.ingresos += num(m.amount)
    if (m.type === "TRANSFER_IN") b.transfers += num(m.amount)
    yearMap.set(key, b)
  }
  const yearDaily = Array.from(yearMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, b]) => ({
      date: key, label: fmtDate(key, "dd MMM"),
      total: b.total, cash: b.cash, yape: b.yape, credit: b.credit,
      gastos: b.gastos, retiros: b.retiros, ingresos: b.ingresos, transfers: b.transfers,
      neto: b.total + b.ingresos - b.gastos - b.retiros,
    }))

  return {
    range,
    source: "cloud" as const,
    user: null, // filled by caller
    cash: num(cash), yape: num(yape), receivable: 0, total: num(cash) + num(yape),
    overview: { todaySales, monthSales, yearSales, yearDaily },
    period: {
      salesTotal, cashSales, yapeSales, creditSales, otherSales,
      gastos, retiros, ingresos, transfers, yapeToCash, cashToYape, neto, margen, avgDaily,
      bestDay, daysCount, prevSalesTotal, changePct,
    },
    daily,
    methods: { yape: yapeSales, efectivo: cashSales, fiado: creditSales, total: salesTotal },
    profitability: { ingresos: salesTotal + ingresos, gastos, retiros, neto, margen },
    openShift: openShift ? {
      id: openShift.id, status: openShift.status, date: openShift.date,
      openingCash: num(openShift.opening_cash ?? openShift.openingCash),
      openingYape: num(openShift.opening_yape ?? openShift.openingYape),
      expectedCash: num(openShift.expected_cash ?? openShift.expectedCash),
      expectedYape: num(openShift.expected_yape ?? openShift.expectedYape),
      realCash: openShift.real_cash ?? openShift.realCash ?? null,
      realYape: openShift.real_yape ?? openShift.realYape ?? null,
      cashDiff: openShift.cash_diff ?? openShift.cashDiff ?? null,
      yapeDiff: openShift.yape_diff ?? openShift.yapeDiff ?? null,
    } : null,
    movements: movements.slice(0, 20).map((m: any) => ({
      id: m.id, type: m.type, category: m.category, amount: num(m.amount),
      description: m.description, date: m.date, status: m.status, method: m.method, created_at: m.created_at,
    })),
    shifts: shifts.slice(0, 10).map((s: any) => ({
      id: s.id, date: s.date, status: s.status,
      realCash: s.real_cash ?? s.realCash ?? null,
      cashDiff: s.cash_diff ?? s.cashDiff ?? null,
      expectedCash: num(s.expected_cash ?? s.expectedCash),
    })),
  }
}

// ---------- Local (Prisma) path ----------
async function localData(range: Range) {
  const now = new Date()
  const { start, end, prevStart, prevEnd } = rangeBounds(range)

  const balances = await (await import("@/lib/finance")).getAccountBalances()
  const openShift = await db.shift.findFirst({ where: { status: "OPEN" }, orderBy: { date: "desc" } })
  const todayShift = await db.shift.findFirst({ where: { date: { gte: startOfDayTz(now), lte: endOfDayTz(now) } } })
  const shift = todayShift || openShift
  const expected = shift ? await (await import("@/lib/finance")).computeExpectedBalances(shift.id) : null

  const allSales = await db.saleSummary.findMany({ orderBy: { date: "asc" } })
  const periodSales = allSales.filter((s) => inRange(s.date.toISOString(), start, end))
  const prevSales = prevStart && prevEnd ? allSales.filter((s) => inRange(s.date.toISOString(), prevStart, prevEnd)) : []

  const salesTotal = periodSales.reduce((a, s) => a + Number(s.totalSales), 0)
  const cashSales = periodSales.reduce((a, s) => a + Number(s.cashSales), 0)
  const yapeSales = periodSales.reduce((a, s) => a + Number(s.yapeSales), 0)
  const creditSales = periodSales.reduce((a, s) => a + Number(s.creditSales), 0)
  const otherSales = periodSales.reduce((a, s) => a + Number(s.otherSales), 0)
  const prevSalesTotal = prevSales.reduce((a, s) => a + Number(s.totalSales), 0)

  const allMovements = await db.movement.findMany({ where: { status: "VALID" }, orderBy: { createdAt: "desc" } })
  const periodMovs = allMovements.filter((m) => inRange(m.date.toISOString(), start, end))

  const gastos = periodMovs.filter((m) => m.type === "EXPENSE").reduce((a, m) => a + Number(m.amount), 0)
  const retiros = periodMovs.filter((m) => m.type === "WITHDRAWAL").reduce((a, m) => a + Number(m.amount), 0)
  const ingresos = periodMovs.filter((m) => m.type === "INCOME").reduce((a, m) => a + Number(m.amount), 0)
  const transfers = periodMovs.filter((m) => m.type === "TRANSFER_IN").reduce((a, m) => a + Number(m.amount), 0)
  const yapeToCash = periodMovs.filter((m) => m.type === "TRANSFER_IN" && m.method === "CASH").reduce((a, m) => a + Number(m.amount), 0)
  const cashToYape = periodMovs.filter((m) => m.type === "TRANSFER_IN" && m.method === "YAPE").reduce((a, m) => a + Number(m.amount), 0)
  const neto = salesTotal + ingresos - gastos - retiros

  // daily buckets
  const dayMap = new Map<string, { total: number; cash: number; yape: number; credit: number; gastos: number; retiros: number; ingresos: number; transfers: number; yapeToCash: number; cashToYape: number }>()
  const emptyBucket = () => ({ total: 0, cash: 0, yape: 0, credit: 0, gastos: 0, retiros: 0, ingresos: 0, transfers: 0, yapeToCash: 0, cashToYape: 0 })
  for (const s of periodSales) {
    const key = dayKey(s.date)
    const b = dayMap.get(key) || emptyBucket()
    b.total += Number(s.totalSales)
    b.cash += Number(s.cashSales)
    b.yape += Number(s.yapeSales)
    b.credit += Number(s.creditSales)
    dayMap.set(key, b)
  }
  for (const m of periodMovs) {
    const key = dayKey(m.date)
    const b = dayMap.get(key) || emptyBucket()
    if (m.type === "EXPENSE") b.gastos += Number(m.amount)
    if (m.type === "WITHDRAWAL") b.retiros += Number(m.amount)
    if (m.type === "INCOME") b.ingresos += Number(m.amount)
    if (m.type === "TRANSFER_IN") {
      b.transfers += Number(m.amount)
      if (m.method === "CASH") b.yapeToCash += Number(m.amount)
      if (m.method === "YAPE") b.cashToYape += Number(m.amount)
    }
    dayMap.set(key, b)
  }

  const daily = Array.from(dayMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, b]) => ({
      date: key,
      label: fmtDate(key, "dd MMM"),
      total: b.total,
      cash: b.cash,
      yape: b.yape,
      credit: b.credit,
      gastos: b.gastos,
      retiros: b.retiros,
      ingresos: b.ingresos,
      transfers: b.transfers,
      yapeToCash: b.yapeToCash,
      cashToYape: b.cashToYape,
      neto: b.total + b.ingresos - b.gastos - b.retiros,
    }))

  const daysCount = daily.length || (range === "today" ? 1 : 0)
  const avgDaily = daysCount > 0 ? salesTotal / daysCount : 0
  let bestDay: { date: string; amount: number } | null = null
  for (const d of daily) {
    if (!bestDay || d.total > bestDay.amount) bestDay = { date: d.date, amount: d.total }
  }
  if (!bestDay && range === "today") bestDay = { date: dayKey(now), amount: salesTotal }

  const totalIn = salesTotal + ingresos
  const margen = totalIn > 0 ? Math.min(100, (neto / totalIn) * 100) : 0
  const changePct = prevSalesTotal > 0 ? ((salesTotal - prevSalesTotal) / prevSalesTotal) * 100 : null

  const bToday = rangeBounds("today")
  const bMonth = rangeBounds("month")
  const bYear = rangeBounds("year")
  const todaySales = allSales.filter((s) => inRange(s.date.toISOString(), bToday.start, bToday.end)).reduce((a, s) => a + Number(s.totalSales), 0)
  const monthSales = allSales.filter((s) => inRange(s.date.toISOString(), bMonth.start, bMonth.end)).reduce((a, s) => a + Number(s.totalSales), 0)
  const yearSales = allSales.filter((s) => inRange(s.date.toISOString(), bYear.start, bYear.end)).reduce((a, s) => a + Number(s.totalSales), 0)

  const yearMap = new Map<string, ReturnType<typeof emptyBucket>>()
  for (const s of allSales.filter((x) => inRange(x.date.toISOString(), bYear.start, bYear.end))) {
    const key = dayKey(s.date)
    const b = yearMap.get(key) || emptyBucket()
    b.total += Number(s.totalSales)
    b.cash += Number(s.cashSales)
    b.yape += Number(s.yapeSales)
    b.credit += Number(s.creditSales)
    yearMap.set(key, b)
  }
  for (const m of allMovements.filter((x) => inRange(x.date.toISOString(), bYear.start, bYear.end))) {
    const key = dayKey(m.date)
    const b = yearMap.get(key) || emptyBucket()
    if (m.type === "EXPENSE") b.gastos += Number(m.amount)
    if (m.type === "WITHDRAWAL") b.retiros += Number(m.amount)
    if (m.type === "INCOME") b.ingresos += Number(m.amount)
    if (m.type === "TRANSFER_IN") b.transfers += Number(m.amount)
    yearMap.set(key, b)
  }
  const yearDaily = Array.from(yearMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, b]) => ({
      date: key, label: fmtDate(key, "dd MMM"),
      total: b.total, cash: b.cash, yape: b.yape, credit: b.credit,
      gastos: b.gastos, retiros: b.retiros, ingresos: b.ingresos, transfers: b.transfers,
      neto: b.total + b.ingresos - b.gastos - b.retiros,
    }))

  const allShifts = await db.shift.findMany({ orderBy: { date: "desc" }, take: 10 })

  return {
    range,
    source: "local" as const,
    cash: balances.cash, yape: balances.yape, receivable: expected?.expectedReceivable ?? 0,
    total: balances.cash + balances.yape,
    overview: { todaySales, monthSales, yearSales, yearDaily },
    period: {
      salesTotal, cashSales, yapeSales, creditSales, otherSales,
      gastos, retiros, ingresos, transfers, yapeToCash, cashToYape, neto, margen, avgDaily,
      bestDay, daysCount, prevSalesTotal, changePct,
    },
    daily,
    methods: { yape: yapeSales, efectivo: cashSales, fiado: creditSales, total: salesTotal },
    profitability: { ingresos: salesTotal + ingresos, gastos, retiros, neto, margen },
    openShift: shift ? {
      id: shift.id, status: shift.status, date: shift.date.toISOString(),
      openingCash: Number(shift.openingCashBalance), openingYape: Number(shift.openingYapeBalance),
      expectedCash: expected?.expectedCash ?? Number(shift.expectedCashBalance),
      expectedYape: expected?.expectedYape ?? Number(shift.expectedYapeBalance),
      realCash: shift.realCashBalance ? Number(shift.realCashBalance) : null,
      realYape: shift.realYapeBalance ? Number(shift.realYapeBalance) : null,
      cashDiff: shift.cashDifference ? Number(shift.cashDifference) : null,
      yapeDiff: shift.yapeDifference ? Number(shift.yapeDifference) : null,
    } : null,
    movements: allMovements.slice(0, 20).map((m: any) => ({
      id: m.id, type: m.type, category: m.category, amount: Number(m.amount),
      description: m.description, date: m.date.toISOString(), status: m.status, method: m.method, created_at: m.createdAt.toISOString(),
    })),
    shifts: allShifts.map((s: any) => ({
      id: s.id, date: s.date.toISOString(), status: s.status,
      realCash: s.realCashBalance ? Number(s.realCashBalance) : null,
      cashDiff: s.cashDifference ? Number(s.cashDifference) : null,
      expectedCash: Number(s.expectedCashBalance),
    })),
  }
}

export async function GET(req: Request) {
  const url = new URL(req.url)
  const rangeParam = (url.searchParams.get("range") || "today") as Range
  const range: Range = VALID.includes(rangeParam) ? rangeParam : "today"

  const user = await getSession()
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 })

  const sb = getSupabase()
  let data: any
  if (sb) {
    try {
      data = await cloudData(range)
    } catch {
      data = await localData(range)
    }
  } else {
    data = await localData(range)
  }

  let wallet: any = null
  if (user.role === "ADMIN") {
    try {
      const [walletState, withdrawals, userRow] = await Promise.all([
        getOrInitPersonalWallet(),
        db.movement.findMany({ where: { type: "WITHDRAWAL", status: "VALID" }, orderBy: { date: "desc" } }),
        db.user.findUnique({ where: { id: user.id }, select: { name: true, avatarUrl: true } }),
      ])
      const wSum = computePersonalWalletSummary(walletState, withdrawals)
      wallet = {
        ownerName: userRow?.name || user.name,
        avatarUrl: userRow?.avatarUrl || "/images/kakaktito.jpg",
        currentCashDebt: wSum.currentCashDebt,
        currentCreditDebt: wSum.currentCreditDebt,
        historicalWithdrawalsTotal: wSum.historicalWithdrawalsTotal,
        priorDebtBeforeApp: wSum.priorDebtBeforeApp,
      }
    } catch {}
  }

  data.user = { name: user.name, email: user.email, role: user.role }
  data.wallet = wallet
  return NextResponse.json(data)
}
