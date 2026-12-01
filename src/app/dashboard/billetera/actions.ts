"use server"

import { revalidatePath } from "next/cache"
import { db } from "@/lib/db"
import { requireAdmin, auditLog } from "@/lib/auth"
import { startOfDayTz, endOfDayTz } from "@/lib/format"
import { computeExpectedBalances } from "@/lib/finance"
import { syncAll } from "@/lib/sync"
import {
  getOrInitPersonalWallet,
  savePersonalWallet,
  type PersonalWalletEntry,
} from "@/lib/personal-wallet"

function revalidateWalletAndDashboard() {
  ;[
    "/dashboard",
    "/dashboard/billetera",
    "/dashboard/movimientos",
    "/dashboard/gastos",
    "/dashboard/estadisticas",
    "/dashboard/historial",
    "/dashboard/cierre",
  ].forEach((p) => revalidatePath(p))
  if (process.env.SYNC_REMOTE_URL && process.env.SYNC_SECRET) {
    void syncAll().catch(() => {})
  }
}

async function ensureOpenShiftTx(tx: any, date: Date, userId: string) {
  const existing = await tx.shift.findFirst({
    where: { date: { gte: startOfDayTz(date), lte: endOfDayTz(date) } },
  })
  if (existing) {
    if (existing.status !== "OPEN") {
      return { error: "La caja de hoy ya está cerrada. Ábrela o usa un ajuste." }
    }
    return { shift: existing }
  }

  const cash = await tx.account.findFirst({ where: { type: "CASH", active: true } })
  const yape = await tx.account.findFirst({ where: { type: "YAPE", active: true } })
  if (!cash || !yape) return { error: "Cuentas Efectivo/Yape no configuradas." }

  const lastShift = await tx.shift.findFirst({ where: { status: "CLOSED" }, orderBy: { date: "desc" } })
  const openingReceivable = Number((lastShift as any)?.realReceivableBalance ?? (lastShift as any)?.expectedReceivableBalance ?? 0)

  const shift = await tx.shift.create({
    data: {
      date: startOfDayTz(date),
      status: "OPEN",
      openingCashBalance: cash.balance,
      openingYapeBalance: yape.balance,
      expectedCashBalance: cash.balance,
      expectedYapeBalance: yape.balance,
      openingReceivableBalance: openingReceivable,
      expectedReceivableBalance: openingReceivable,
      notes: "Apertura automática desde Mi Billetera",
      openedByUserId: userId,
    },
  })

  await tx.movement.create({
    data: {
      date: startOfDayTz(date),
      time: new Date().toTimeString().slice(0, 5),
      type: "OPENING",
      accountId: cash.id,
      method: "CASH",
      category: "Apertura",
      amount: 0,
      description: "Apertura automática - saldo inicial (carryover)",
      status: "VALID",
      createdByUserId: userId,
      shiftId: shift.id,
    },
  })

  return { shift }
}

async function refreshShiftExpectedTx(tx: any, shiftId: string) {
  const { expectedCash, expectedYape, expectedReceivable } = await computeExpectedBalances(shiftId, tx)
  await tx.shift.update({
    where: { id: shiftId },
    data: {
      expectedCashBalance: expectedCash,
      expectedYapeBalance: expectedYape,
      expectedReceivableBalance: expectedReceivable,
    },
  })
}

export async function payToCajaAction(input: {
  target: "CASH_DEBT" | "CREDIT_DEBT"
  method: "CASH" | "YAPE"
  amount: number
  note?: string
  affectCaja: boolean
}) {
  try {
    const session = await requireAdmin()
    const amount = Number(input.amount)
    if (!Number.isFinite(amount) || amount <= 0) {
      return { ok: false as const, error: "Ingresa un monto válido mayor a 0." }
    }

    const note = (input.note || "").trim() || (input.target === "CREDIT_DEBT" ? "Abono a deuda en crédito" : "Abono a deuda personal")
    const wallet = await getOrInitPersonalWallet()
    const now = new Date()

    const result = await db.$transaction(async (tx) => {
      let movementId: string | undefined

      if (input.affectCaja) {
        const open = await ensureOpenShiftTx(tx, now, session.id)
        if ("error" in open) return { ok: false as const, error: open.error }

        const account = await tx.account.findFirst({ where: { type: input.method, active: true } })
        if (!account) return { ok: false as const, error: `Cuenta ${input.method} no encontrada.` }

        const mov = await tx.movement.create({
          data: {
            date: now,
            time: now.toTimeString().slice(0, 5),
            type: "INCOME",
            accountId: account.id,
            method: input.method,
            category: input.target === "CREDIT_DEBT" ? "Abono deuda crédito" : "Abono deuda personal",
            amount,
            description: `${note} (desde Mi Billetera)`,
            status: "VALID",
            createdByUserId: session.id,
            shiftId: open.shift.id,
          },
        })
        movementId = mov.id

        await tx.account.update({
          where: { id: account.id },
          data: { balance: Number(account.balance) + amount },
        })
        await refreshShiftExpectedTx(tx, open.shift.id)
      }

      const entry: PersonalWalletEntry = {
        id: `pw_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        date: now.toISOString(),
        type: input.target === "CREDIT_DEBT" ? "CREDIT_PAY" : input.affectCaja ? "PAY_CASH_DEBT" : "EXTERNAL_CASH_PAY",
        amount,
        method: input.affectCaja ? input.method : "EXTERNAL",
        note,
        movementId,
        createdBy: session.name,
      }

      const nextState = { ...wallet, entries: [entry, ...wallet.entries] }
      await savePersonalWallet(nextState, tx)
      await auditLog({
        userId: session.id,
        action: "WALLET_PAY",
        entity: "PersonalWallet",
        entityId: entry.id,
        newData: { target: input.target, method: input.method, amount, affectCaja: input.affectCaja, movementId },
        tx,
      })

      return { ok: true as const }
    })

    if (!result.ok) return result
    revalidateWalletAndDashboard()
    return { ok: true as const }
  } catch (e: any) {
    return { ok: false as const, error: e?.message || "Error al registrar abono." }
  }
}

export async function takeFromCajaAction(input: {
  method: "CASH" | "YAPE"
  amount: number
  note?: string
}) {
  try {
    const session = await requireAdmin()
    const amount = Number(input.amount)
    if (!Number.isFinite(amount) || amount <= 0) {
      return { ok: false as const, error: "Ingresa un monto válido mayor a 0." }
    }

    const note = (input.note || "").trim() || "Retiro personal desde Mi Billetera"
    const wallet = await getOrInitPersonalWallet()
    const now = new Date()

    const result = await db.$transaction(async (tx) => {
      const open = await ensureOpenShiftTx(tx, now, session.id)
      if ("error" in open) return { ok: false as const, error: open.error }

      const account = await tx.account.findFirst({ where: { type: input.method, active: true } })
      if (!account) return { ok: false as const, error: `Cuenta ${input.method} no encontrada.` }

      if (Number(account.balance) < amount) {
        return { ok: false as const, error: `Saldo insuficiente en ${account.name} (disponible S/ ${Number(account.balance).toFixed(2)}).` }
      }

      const mov = await tx.movement.create({
        data: {
          date: now,
          time: now.toTimeString().slice(0, 5),
          type: "WITHDRAWAL",
          accountId: account.id,
          method: input.method,
          category: "Uso personal",
          amount,
          description: note,
          status: "VALID",
          createdByUserId: session.id,
          shiftId: open.shift.id,
        },
      })

      await tx.account.update({
        where: { id: account.id },
        data: { balance: Number(account.balance) - amount },
      })
      await refreshShiftExpectedTx(tx, open.shift.id)

      const entry: PersonalWalletEntry = {
        id: `pw_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        date: now.toISOString(),
        type: "TAKE_FROM_CAJA",
        amount,
        method: input.method,
        note,
        movementId: mov.id,
        createdBy: session.name,
      }

      const nextState = { ...wallet, entries: [entry, ...wallet.entries] }
      await savePersonalWallet(nextState, tx)
      await auditLog({
        userId: session.id,
        action: "WALLET_TAKE",
        entity: "PersonalWallet",
        entityId: entry.id,
        newData: { method: input.method, amount, movementId: mov.id },
        tx,
      })

      return { ok: true as const }
    })

    if (!result.ok) return result
    revalidateWalletAndDashboard()
    return { ok: true as const }
  } catch (e: any) {
    return { ok: false as const, error: e?.message || "Error al retirar de caja." }
  }
}

export async function addExternalWalletEntryAction(input: {
  kind: "EXTERNAL_CASH_ADD" | "EXTERNAL_CASH_PAY" | "CREDIT_ADD" | "CREDIT_PAY"
  amount: number
  note: string
}) {
  try {
    const session = await requireAdmin()
    const amount = Number(input.amount)
    if (!Number.isFinite(amount) || amount <= 0) {
      return { ok: false as const, error: "Ingresa un monto válido mayor a 0." }
    }
    const note = (input.note || "").trim() || "Registro manual en Mi Billetera"

    const wallet = await getOrInitPersonalWallet()
    const entry: PersonalWalletEntry = {
      id: `pw_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      date: new Date().toISOString(),
      type: input.kind,
      amount,
      method: "EXTERNAL",
      note,
      createdBy: session.name,
    }

    await savePersonalWallet({ ...wallet, entries: [entry, ...wallet.entries] })
    await auditLog({
      userId: session.id,
      action: "WALLET_EXTERNAL",
      entity: "PersonalWallet",
      entityId: entry.id,
      newData: entry,
    })

    revalidateWalletAndDashboard()
    return { ok: true as const }
  } catch (e: any) {
    return { ok: false as const, error: e?.message || "Error al guardar registro." }
  }
}

export async function updateWalletBasesAction(input: {
  baseCashDebt: number
  creditDebt: number
}) {
  try {
    const session = await requireAdmin()
    const baseCashDebt = Number(input.baseCashDebt)
    const creditDebt = Number(input.creditDebt)
    if (!Number.isFinite(baseCashDebt) || baseCashDebt < 0 || !Number.isFinite(creditDebt) || creditDebt < 0) {
      return { ok: false as const, error: "Montos inválidos." }
    }

    const wallet = await getOrInitPersonalWallet()
    await savePersonalWallet({ ...wallet, baseCashDebt, creditDebt })
    await auditLog({
      userId: session.id,
      action: "WALLET_UPDATE_BASES",
      entity: "PersonalWallet",
      previousData: { baseCashDebt: wallet.baseCashDebt, creditDebt: wallet.creditDebt },
      newData: { baseCashDebt, creditDebt },
    })

    revalidateWalletAndDashboard()
    return { ok: true as const }
  } catch (e: any) {
    return { ok: false as const, error: e?.message || "Error al actualizar montos base." }
  }
}

export async function reclassifyWithdrawalToStoreAction(input: {
  movementId: string
  category?: string
}) {
  try {
    const session = await requireAdmin()
    const wallet = await getOrInitPersonalWallet()

    const result = await db.$transaction(async (tx) => {
      const mov = await tx.movement.findUnique({ where: { id: input.movementId } })
      if (!mov || mov.status !== "VALID" || mov.type !== "WITHDRAWAL") {
        return { ok: false as const, error: "Movimiento no válido o ya reclasificado." }
      }

      const newCategory = (input.category || "").trim() || (mov.category === "Uso personal" ? "Servicios" : mov.category)
      await tx.movement.update({
        where: { id: mov.id },
        data: {
          type: "EXPENSE",
          category: newCategory,
          updatedByUserId: session.id,
        },
      })

      const entry: PersonalWalletEntry = {
        id: `pw_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        date: new Date().toISOString(),
        type: "RECLASSIFY_TO_STORE",
        amount: Number(mov.amount),
        method: mov.method as any,
        note: `Reclasificado a Gasto de Tienda (${newCategory}): ${mov.description || mov.category}`,
        movementId: mov.id,
        createdBy: session.name,
      }

      await savePersonalWallet({ ...wallet, entries: [entry, ...wallet.entries] }, tx)
      await auditLog({
        userId: session.id,
        action: "RECLASSIFY_TO_STORE_EXPENSE",
        entity: "Movement",
        entityId: mov.id,
        previousData: { type: mov.type, category: mov.category },
        newData: { type: "EXPENSE", category: newCategory },
        tx,
      })

      return { ok: true as const }
    })

    if (!result.ok) return result
    revalidateWalletAndDashboard()
    return { ok: true as const }
  } catch (e: any) {
    return { ok: false as const, error: e?.message || "Error al reclasificar gasto." }
  }
}
