import { db } from "@/lib/db"
import { requireAdmin } from "@/lib/auth"
import { getAccountBalances, calcNetFlow } from "@/lib/finance"
import { startOfDayTz, endOfDayTz, fmtDate } from "@/lib/format"
import { getOrInitPersonalWallet, computePersonalWalletSummary } from "@/lib/personal-wallet"
import { BilleteraClient } from "@/components/billetera/billetera-client"

export const dynamic = "force-dynamic"

export default async function BilleteraPage() {
  const session = await requireAdmin()
  const now = new Date()
  const start = startOfDayTz(now)
  const end = endOfDayTz(now)
  const ymd = fmtDate(start, "yyyy-MM-dd")
  const [yearStr, monthStr] = ymd.split("-")
  const monthStart = startOfDayTz(new Date(`${yearStr}-${monthStr}-01T12:00:00`))

  const [userRow, accounts, wallet, withdrawalsRaw, storeExpensesRaw, monthMovements] = await Promise.all([
    db.user.findUnique({
      where: { id: session.id },
      select: { id: true, name: true, email: true, avatarUrl: true },
    }),
    getAccountBalances(),
    getOrInitPersonalWallet(),
    db.movement.findMany({
      where: { type: "WITHDRAWAL", status: "VALID" },
      orderBy: { date: "desc" },
    }),
    db.movement.findMany({
      where: { type: "EXPENSE", status: "VALID" },
      orderBy: { date: "desc" },
      take: 100,
    }),
    db.movement.findMany({
      where: { date: { gte: monthStart, lte: end }, status: "VALID" },
    }),
  ])

  const summary = computePersonalWalletSummary(wallet, withdrawalsRaw)
  const monthFlow = calcNetFlow(monthMovements)
  const cutoffMs = new Date(wallet.cutoffIso).getTime()

  return (
    <BilleteraClient
      user={{
        id: userRow?.id || session.id,
        name: userRow?.name || session.name,
        email: userRow?.email || session.email,
        avatarUrl: userRow?.avatarUrl || null,
      }}
      accounts={{ cash: accounts.cash, yape: accounts.yape, total: accounts.total }}
      summary={summary}
      creditBase={wallet.creditDebt}
      monthStats={{
        income: monthFlow.income,
        storeExpense: monthFlow.expense,
        withdrawals: monthFlow.withdrawals,
      }}
      withdrawals={withdrawalsRaw.map((w) => ({
        id: w.id,
        date: w.date.toISOString(),
        time: w.time,
        amount: Number(w.amount),
        method: w.method,
        category: w.category,
        description: w.description,
        isHistorical: new Date(w.createdAt).getTime() <= cutoffMs,
      }))}
      storeExpenses={storeExpensesRaw.map((e) => ({
        id: e.id,
        date: e.date.toISOString(),
        amount: Number(e.amount),
        method: e.method,
        category: e.category,
        description: e.description,
      }))}
      entries={wallet.entries}
    />
  )
}
