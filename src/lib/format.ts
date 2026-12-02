import { formatInTimeZone, toZonedTime } from "date-fns-tz"
import { formatDistanceToNowStrict, parseISO } from "date-fns"

const rawTz = (process.env.APP_TZ || process.env.TZ || "").trim()
const TZ = rawTz && !rawTz.startsWith(":") && rawTz !== "UTC" ? rawTz : "America/Lima"
const CURRENCY_SYMBOL = process.env.DEFAULT_CURRENCY_SYMBOL || "S/"

export function money(value: number | string | null | undefined): string {
  const n = Number(value ?? 0)
  const sign = n < 0 ? "-" : ""
  const abs = Math.abs(n)
  return `${sign}${CURRENCY_SYMBOL} ${abs.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function fmtDate(date: Date | string, pattern = "dd/MM/yyyy"): string {
  const d = typeof date === "string" ? parseISO(date) : date
  return formatInTimeZone(d, TZ, pattern)
}

export function fmtDateTime(date: Date | string): string {
  return fmtDate(date, "dd/MM/yyyy HH:mm")
}

export function fmtTime(date: Date | string): string {
  return fmtDate(date, "HH:mm")
}

export function relativeTime(date: Date | string): string {
  const d = typeof date === "string" ? parseISO(date) : date
  return formatDistanceToNowStrict(d, { addSuffix: true })
}

function businessYmd(date: Date): string {
  // Business day cutoff at 01:00 Lima. 00:00-00:59 belongs to previous business day.
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hour12: false }).formatToParts(date)
  const g = (t: string) => parts.find((p) => p.type === t)?.value || ""
  let y = Number(g("year")), m = Number(g("month")), d = Number(g("day"))
  const h = Number(g("hour"))
  if (h < 1) {
    const prev = new Date(Date.UTC(y, m - 1, d) - 86400000)
    y = prev.getUTCFullYear(); m = prev.getUTCMonth() + 1; d = prev.getUTCDate()
  }
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`
}

function limaInstant(ymd: string, time: string): Date {
  // Build a Date representing ymd+time in Lima TZ.
  const local = new Date(`${ymd}T${time}`)
  const tzDate = toZonedTime(local, TZ)
  const diff = local.getTime() - tzDate.getTime()
  return new Date(local.getTime() + diff)
}

export function startOfDayTz(date: Date): Date {
  const ymd = businessYmd(date)
  return limaInstant(ymd, "01:00:00.000")
}

export function endOfDayTz(date: Date): Date {
  const ymd = businessYmd(date)
  const [y, m, d] = ymd.split("-").map(Number)
  const next = new Date(Date.UTC(y, m - 1, d) + 86400000)
  const nextYmd = `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-${String(next.getUTCDate()).padStart(2, "0")}`
  return limaInstant(nextYmd, "00:59:59.999")
}

export function nowTz(): Date {
  return new Date()
}

export function dayKey(date: Date | string): string {
  const d = typeof date === "string" ? parseISO(date) : date
  return businessYmd(d)
}

export function businessDateStr(date: Date = new Date()): string {
  return businessYmd(date)
}

export { TZ, CURRENCY_SYMBOL }
