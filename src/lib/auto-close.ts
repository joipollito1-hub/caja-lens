import { db } from "./db"
import { auditLog } from "./auth"
import { startOfDayTz, endOfDayTz, TZ } from "./format"
import { computeExpectedBalances } from "./finance"

function limaNowParts() {
  const now = new Date()
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(now)
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0)
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute") }
}

export async function autoCloseOverdueShifts() {
  const { year, month, day, hour } = limaNowParts()
  // Auto-close runs at/after 01:00 Lima; any OPEN shift from before today's date should be closed.
  if (hour < 1) return { closed: 0 }

  const todayStr = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
  const todayStart = startOfDayTz(new Date(`${todayStr}T12:00:00`))

  const overdue = await db.shift.findMany({
    where: { status: "OPEN", date: { lt: todayStart } },
  })

  let closed = 0
  for (const shift of overdue) {
    try {
      const { expectedCash, expectedYape, expectedReceivable } = await computeExpectedBalances(shift.id)
      const [cashAcc, yapeAcc] = await Promise.all([
        db.account.findFirst({ where: { type: "CASH", active: true } }),
        db.account.findFirst({ where: { type: "YAPE", active: true } }),
      ])
      await db.$transaction(async (tx) => {
        await tx.shift.update({
          where: { id: shift.id },
          data: {
            status: "CLOSED",
            expectedCashBalance: expectedCash,
            expectedYapeBalance: expectedYape,
            realCashBalance: expectedCash,
            realYapeBalance: expectedYape,
            cashDifference: 0,
            yapeDifference: 0,
            expectedReceivableBalance: expectedReceivable,
            realReceivableBalance: expectedReceivable,
            receivableDifference: 0,
            notes: (shift.notes ? shift.notes + "\n" : "") + "Cierre automático a la 01:00 AM (America/Lima). Real asumido = esperado.",
            closedByUserId: shift.openedByUserId,
            closedAt: new Date(),
          } as any,
        })
        if (cashAcc) await tx.account.update({ where: { id: cashAcc.id }, data: { balance: expectedCash } })
        if (yapeAcc) await tx.account.update({ where: { id: yapeAcc.id }, data: { balance: expectedYape } })
      })
      await auditLog({
        userId: shift.openedByUserId,
        action: "AUTO_CLOSE_SHIFT",
        entity: "Shift",
        entityId: shift.id,
        newData: { expectedCash, expectedYape, reason: "auto-1am" },
      })
      closed++
    } catch (e) {
      console.error("autoClose failed", shift.id, e)
    }
  }
  return { closed }
}
