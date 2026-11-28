import { Prisma } from "@prisma/client"
import { db } from "./db"
import { endOfDayTz, startOfDayTz } from "./format"

type DbClient = Prisma.TransactionClient | typeof db

export type BalanceSnapshot = {
  cash: number
  yape: number
  total: number
  expectedCash: number
  expectedYape: number
}

export async function getAccountBalances(): Promise<{ cash: number; yape: number; total: number }> {
  const accounts = await db.account.findMany({ where: { active: true } })
  const cash = Number(accounts.find((a) => a.type === "CASH")?.balance ?? 0)
  const yape = Number(accounts.find((a) => a.type === "YAPE")?.balance ?? 0)
  return { cash, yape, total: cash + yape }
}

export async function getShiftByDate(date: Date) {
  const start = startOfDayTz(date)
  const end = endOfDayTz(date)
  return db.shift.findFirst({
    where: { date: { gte: start, lte: end } },
    include: { openedBy: true, closedBy: true },
  })
}

export async function getCurrentOpenShift() {
  return db.shift.findFirst({
    where: { status: "OPEN" },
    orderBy: { date: "desc" },
    include: { openedBy: true, closedBy: true },
  })
}

export async function getLatestShift() {
  return db.shift.findFirst({
    orderBy: { date: "desc" },
    include: { openedBy: true, closedBy: true },
  })
}

export async function computeExpectedBalances(shiftId: string, client: DbClient = db) {
  const shift = await client.shift.findUnique({ where: { id: shiftId } })
  if (!shift) throw new Error("Turno no encontrado")

  const movements = await client.movement.findMany({
    where: { shiftId, status: "VALID" },
    include: { account: true },
  })

  let expectedCash = Number(shift.openingCashBalance)
  let expectedYape = Number(shift.openingYapeBalance)
  let expectedReceivable = Number((shift as any).openingReceivableBalance ?? 0)

  for (const m of movements) {
    const amt = Number(m.amount)
    const isCash = m.account.type === "CASH"
    const sign = ["INCOME", "TRANSFER_IN", "ADJUSTMENT", "CREDIT_COLLECTION"].includes(m.type) ? 1
      : ["EXPENSE", "WITHDRAWAL", "TRANSFER_OUT"].includes(m.type) ? -1
      : 0
    if (sign !== 0) {
      if (isCash) expectedCash += sign * amt
      else if (m.account.type === "YAPE") expectedYape += sign * amt
    }
    if (m.type === "CREDIT_SALE") expectedReceivable += amt
    if (m.type === "CREDIT_COLLECTION") expectedReceivable -= amt
  }

  return { expectedCash, expectedYape, expectedReceivable }
}

export function calcNetFlow(movements: { type: string; amount: any; status: string }[]) {
  let income = 0
  let expense = 0
  let withdrawals = 0
  for (const m of movements) {
    if (m.status !== "VALID") continue
    const amt = Number(m.amount)
    if (m.type === "INCOME") income += amt
    else if (m.type === "EXPENSE") expense += amt
    else if (m.type === "WITHDRAWAL") withdrawals += amt
  }
  return {
    income,
    expense,
    withdrawals,
    net: income - expense, // retiro personal no reduce utilidad operativa
    availableDelta: income - expense - withdrawals,
  }
}
