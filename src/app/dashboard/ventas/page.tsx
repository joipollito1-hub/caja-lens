import { getAccountBalances, getShiftByDate, getCurrentOpenShift, getLatestShift } from "@/lib/finance"
import { db } from "@/lib/db"
import { startOfDayTz, endOfDayTz } from "@/lib/format"
import VentasForm from "./ventas-form"

export const dynamic = "force-dynamic"

export default async function VentasPage() {
  const now = new Date()
  const [balances, todayShift, openShift] = await Promise.all([
    getAccountBalances(),
    getShiftByDate(now),
    getCurrentOpenShift(),
  ])
  const shift = todayShift || openShift || await getLatestShift()
  const day = shift ? new Date(shift.date) : now
  const todaySummary = await db.saleSummary.findFirst({
    where: { date: { gte: startOfDayTz(day), lte: endOfDayTz(day) } },
    orderBy: { createdAt: "desc" },
  })
  const savedCash = todaySummary ? Number(todaySummary.cashSales) + Number(todaySummary.otherSales) : 0
  const savedYape = todaySummary ? Number(todaySummary.yapeSales) : 0
  const savedRec = todaySummary ? Number(todaySummary.creditSales) : 0
  const baseCash = balances.cash
  const baseYape = balances.yape
  const baseRec = Number((shift as any)?.expectedReceivableBalance ?? (shift as any)?.openingReceivableBalance ?? 0)
  return (
    <VentasForm
      openingCash={Number(shift?.openingCashBalance ?? 0)}
      openingYape={Number(shift?.openingYapeBalance ?? 0)}
      openingReceivable={Number((shift as any)?.openingReceivableBalance ?? 0)}
      currentCash={baseCash}
      currentYape={baseYape}
      currentReceivable={baseRec}
      defaultPosTotal={todaySummary ? Number(todaySummary.totalSales) : undefined}
      defaultCashNow={todaySummary ? Number(balances.cash) : undefined}
      defaultYapeNow={todaySummary ? Number(balances.yape) : undefined}
      defaultRecNow={todaySummary ? Number((shift as any)?.expectedReceivableBalance ?? 0) : undefined}
      savedAt={todaySummary?.createdAt?.toISOString()}
    />
  )
}
