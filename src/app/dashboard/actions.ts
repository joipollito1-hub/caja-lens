"use server"

import { Prisma } from "@prisma/client"
import { revalidatePath } from "next/cache"
import bcrypt from "bcryptjs"
import { z } from "zod"
import { db } from "@/lib/db"
import { requireAuth, requireAdmin, auditLog } from "@/lib/auth"
import { movementSchema, transferSchema, saleSchema, openShiftSchema, closeShiftSchema, creditSaleSchema, creditCollectionSchema, voidMovementSchema, updateProfileSchema } from "@/lib/validations"
import { startOfDayTz, endOfDayTz } from "@/lib/format"
import { computeExpectedBalances } from "@/lib/finance"
import { syncAll } from "@/lib/sync"

type Tx = Prisma.TransactionClient

function revalidateAll() {
  ;["/dashboard", "/dashboard/registro", "/dashboard/movimientos", "/dashboard/ventas", "/dashboard/gastos", "/dashboard/transferencias", "/dashboard/cierre", "/dashboard/estadisticas", "/dashboard/historial", "/dashboard/configuracion"].forEach((p) => revalidatePath(p))
  if (process.env.SYNC_REMOTE_URL && process.env.SYNC_SECRET) {
    void syncAll().catch(() => {})
  }
}

function movementSign(type: string) {
  if (["INCOME", "TRANSFER_IN", "ADJUSTMENT", "CREDIT_COLLECTION"].includes(type)) return 1
  if (["EXPENSE", "WITHDRAWAL", "TRANSFER_OUT"].includes(type)) return -1
  return 0
}

function num(v: FormDataEntryValue | null | number) {
  if (typeof v === "number") return v
  if (v === null || v === "") return NaN
  return Number(v)
}

function str(v: FormDataEntryValue | null) {
  return String(v ?? "")
}

function optStr(v: FormDataEntryValue | null) {
  const s = String(v ?? "").trim()
  return s || undefined
}

async function getShiftForDateTx(tx: Tx, date: Date) {
  return tx.shift.findFirst({ where: { date: { gte: startOfDayTz(date), lte: endOfDayTz(date) } } })
}

async function refreshShiftExpectedTx(tx: Tx, shiftId: string) {
  const { expectedCash, expectedYape, expectedReceivable } = await computeExpectedBalances(shiftId, tx)
  await tx.shift.update({ where: { id: shiftId }, data: { expectedCashBalance: expectedCash, expectedYapeBalance: expectedYape, expectedReceivableBalance: expectedReceivable } as any })
}

async function ensureOpenShiftTx(tx: Tx, date: Date, userId: string) {
  const existing = await getShiftForDateTx(tx, date)
  if (existing) {
    if (existing.status !== "OPEN") return { ok: false as const, error: "La caja de este día ya está cerrada. Usa un ajuste auditado." as const }
    return { shift: existing }
  }

  const cash = await tx.account.findFirst({ where: { type: "CASH", active: true } })
  const yape = await tx.account.findFirst({ where: { type: "YAPE", active: true } })
  if (!cash || !yape) return { ok: false as const, error: "Cuentas Efectivo/Yape no configuradas." as const }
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
      notes: "Apertura automática por primer movimiento del día",
      openedByUserId: userId,
    } as any,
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
  await auditLog({ userId, action: "AUTO_OPEN_SHIFT", entity: "Shift", entityId: shift.id, newData: { openingCash: Number(cash.balance), openingYape: Number(yape.balance) }, tx })
  return { shift }
}

async function assertForceNegativeAllowed(tx: Tx, session: { id: string; role: string }, accountName: string, amount: number, context: string) {
  if (session.role !== "ADMIN") {
    return { ok: false as const, error: `Saldo insuficiente en ${accountName}. Solo un administrador puede forzar saldo negativo.` as const }
  }
  await auditLog({
    userId: session.id,
    action: "FORCE_NEGATIVE_BALANCE",
    entity: "Account",
    newData: { accountName, amount, context, forcedByRole: session.role },
    tx,
  })
  return null
}

export async function openShift(_: any, formData: FormData) {
  try {
    const session = await requireAuth()
    const parsed = openShiftSchema.safeParse({
      date: str(formData.get("date")),
      openingCashBalance: num(formData.get("openingCashBalance")),
      openingYapeBalance: formData.get("openingYapeBalance") === null || formData.get("openingYapeBalance") === "" ? NaN : num(formData.get("openingYapeBalance")),
      openingReceivableBalance: formData.get("openingReceivableBalance") === null || formData.get("openingReceivableBalance") === "" ? NaN : num(formData.get("openingReceivableBalance")),
      notes: optStr(formData.get("notes")),
    })
    // openingYape/receivable can be omitted in UI; treat NaN as "use default" by re-parsing carefully
    const dateRaw = str(formData.get("date"))
    const date = new Date(dateRaw.includes("T") ? dateRaw : dateRaw + "T12:00:00Z")
    const openingCash = num(formData.get("openingCashBalance") || 0)
    const openingYapeRaw = formData.get("openingYapeBalance")
    const openingReceivableRaw = formData.get("openingReceivableBalance")
    const notes = optStr(formData.get("notes")) || null

    const baseParsed = openShiftSchema.safeParse({
      date: dateRaw,
      openingCashBalance: openingCash,
      openingYapeBalance: openingYapeRaw === null || openingYapeRaw === "" ? 0 : Number(openingYapeRaw),
      openingReceivableBalance: openingReceivableRaw === null || openingReceivableRaw === "" ? 0 : Number(openingReceivableRaw),
      notes,
    })
    if (!baseParsed.success) return { ok: false as const, error: baseParsed.error.issues[0]?.message || "Datos inválidos." }

    const result = await db.$transaction(async (tx) => {
      const existing = await getShiftForDateTx(tx, date)
      if (existing) return { ok: false as const, error: "Ya existe una caja para esta fecha." as const }

      const cash = await tx.account.findFirst({ where: { type: "CASH", active: true } })
      const yape = await tx.account.findFirst({ where: { type: "YAPE", active: true } })
      if (!cash || !yape) return { ok: false as const, error: "Cuentas Efectivo/Yape no configuradas." as const }
      const lastShift = await tx.shift.findFirst({ where: { status: "CLOSED" }, orderBy: { date: "desc" } })
      const carryReceivable = Number((lastShift as any)?.realReceivableBalance ?? (lastShift as any)?.expectedReceivableBalance ?? 0)
      const openingReceivable = openingReceivableRaw === null || openingReceivableRaw === "" ? carryReceivable : Number(openingReceivableRaw)
      const openingYape = openingYapeRaw === null || openingYapeRaw === "" ? Number(yape.balance) : Number(openingYapeRaw)
      if (!Number.isFinite(openingReceivable) || openingReceivable < 0) return { ok: false as const, error: "Saldo por cobrar inicial inválido." as const }
      if (!Number.isFinite(openingYape) || openingYape < 0) return { ok: false as const, error: "Saldo Yape inicial inválido." as const }

      const shift = await tx.shift.create({
        data: {
          date: startOfDayTz(date),
          status: "OPEN",
          openingCashBalance: openingCash,
          openingYapeBalance: openingYape,
          expectedCashBalance: openingCash,
          expectedYapeBalance: openingYape,
          openingReceivableBalance: openingReceivable,
          expectedReceivableBalance: openingReceivable,
          notes,
          openedByUserId: session.id,
        } as any,
      })

      await tx.movement.create({
        data: {
          date: startOfDayTz(date),
          time: new Date().toTimeString().slice(0, 5),
          type: "OPENING",
          accountId: cash.id,
          method: "CASH",
          category: "Apertura",
          amount: openingCash,
          description: "Apertura de caja - saldo inicial declarado",
          status: "VALID",
          createdByUserId: session.id,
          shiftId: shift.id,
        },
      })

      await tx.account.update({ where: { id: cash.id }, data: { balance: openingCash } })
      await tx.account.update({ where: { id: yape.id }, data: { balance: openingYape } })
      await auditLog({ userId: session.id, action: "OPEN_SHIFT", entity: "Shift", entityId: shift.id, newData: { openingCash, openingYape, openingReceivable }, tx })
      return { ok: true as const, shiftId: shift.id }
    })

    if ("error" in result) return { ok: false as const, error: result.error }
    revalidateAll()
    return result
  } catch (e: any) {
    return { ok: false as const, error: e?.message || "Error al abrir caja." }
  }
}

export async function closeShift(_: any, formData: FormData) {
  try {
    const session = await requireAuth()
    const dateRaw = str(formData.get("date"))
    const realCash = num(formData.get("realCashBalance"))
    const realYape = num(formData.get("realYapeBalance"))
    const realReceivableRaw = formData.get("realReceivableBalance")
    const notes = optStr(formData.get("notes")) || null

    const parsed = closeShiftSchema.safeParse({
      date: dateRaw,
      realCashBalance: realCash,
      realYapeBalance: realYape,
      realReceivableBalance: realReceivableRaw === null || realReceivableRaw === "" ? 0 : Number(realReceivableRaw),
      notes,
    })
    if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message || "Datos inválidos." }

    const date = new Date(dateRaw.includes("T") ? dateRaw : dateRaw + "T12:00:00Z")

    const result = await db.$transaction(async (tx) => {
      let shift = await getShiftForDateTx(tx, date)
      if (!shift) shift = await tx.shift.findFirst({ where: { status: "OPEN" }, orderBy: { date: "desc" } })
      if (!shift) return { ok: false as const, error: "No hay caja abierta para cerrar." as const }
      if (shift.status === "CLOSED") return { ok: false as const, error: "La caja ya está cerrada." as const }

      const { expectedCash, expectedYape, expectedReceivable } = await computeExpectedBalances(shift.id, tx)
      const cashDiff = realCash - expectedCash
      const yapeDiff = realYape - expectedYape
      const realReceivable = realReceivableRaw === null || realReceivableRaw === "" ? expectedReceivable : Number(realReceivableRaw)
      if (!Number.isFinite(realReceivable) || realReceivable < 0) return { ok: false as const, error: "Saldo por cobrar inválido." as const }
      const receivableDiff = realReceivable - expectedReceivable

      const [cashAcc, yapeAcc] = await Promise.all([
        tx.account.findFirst({ where: { type: "CASH", active: true } }),
        tx.account.findFirst({ where: { type: "YAPE", active: true } }),
      ])

      await tx.shift.update({
        where: { id: shift.id },
        data: {
          status: "CLOSED",
          expectedCashBalance: expectedCash,
          expectedYapeBalance: expectedYape,
          realCashBalance: realCash,
          realYapeBalance: realYape,
          cashDifference: cashDiff,
          yapeDifference: yapeDiff,
          expectedReceivableBalance: expectedReceivable,
          realReceivableBalance: realReceivable,
          receivableDifference: receivableDiff,
          notes,
          closedByUserId: session.id,
          closedAt: new Date(),
        } as any,
      })
      if (cashAcc) await tx.account.update({ where: { id: cashAcc.id }, data: { balance: realCash } })
      if (yapeAcc) await tx.account.update({ where: { id: yapeAcc.id }, data: { balance: realYape } })

      await auditLog({ userId: session.id, action: "CLOSE_SHIFT", entity: "Shift", entityId: shift.id, newData: { realCash, realYape, expectedCash, expectedYape, cashDiff, yapeDiff, expectedReceivable, realReceivable, receivableDiff }, tx })
      return { ok: true as const, cashDiff, yapeDiff, expectedCash, expectedYape, expectedReceivable, realReceivable, receivableDiff }
    })

    if ("error" in result) return { ok: false as const, error: result.error }
    revalidateAll()
    return result
  } catch (e: any) {
    return { ok: false as const, error: e?.message || "Error al cerrar caja." }
  }
}

export async function createMovement(_: any, formData: FormData) {
  try {
    const session = await requireAuth()
    const parsed = movementSchema.safeParse({
      date: formData.get("date"),
      type: formData.get("type"),
      accountId: formData.get("accountId"),
      method: formData.get("method"),
      category: formData.get("category"),
      amount: num(formData.get("amount")),
      description: optStr(formData.get("description")),
      reference: optStr(formData.get("reference")),
    })
    if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message || "Datos inválidos." }
    const data = parsed.data
    const forceNegative = formData.get("forceNegative") === "true"

    const result = await db.$transaction(async (tx) => {
      const open = await ensureOpenShiftTx(tx, data.date, session.id)
      if ("error" in open) return { ok: false as const, error: open.error }

      const account = await tx.account.findUnique({ where: { id: data.accountId } })
      if (!account || !account.active) return { ok: false as const, error: "Cuenta inválida." as const }

      const sign = movementSign(data.type)
      if (sign === 0) return { ok: false as const, error: "Tipo de movimiento inválido." as const }
      if (sign < 0 && Number(account.balance) < data.amount) {
        if (!forceNegative) return { ok: false as const, error: `Saldo insuficiente en ${account.name}. Confirma para permitir saldo negativo.` as const, needsForce: true }
        const denied = await assertForceNegativeAllowed(tx, session, account.name, data.amount, "createMovement")
        if (denied) return denied
      }

      const movement = await tx.movement.create({
        data: {
          date: startOfDayTz(data.date),
          time: new Date().toTimeString().slice(0, 5),
          type: data.type,
          accountId: data.accountId,
          method: data.method,
          category: data.category,
          amount: data.amount,
          description: data.description || null,
          reference: data.reference || null,
          status: "VALID",
          createdByUserId: session.id,
          shiftId: open.shift.id,
        },
      })
      await tx.account.update({ where: { id: data.accountId }, data: { balance: { increment: sign * data.amount } } })
      await refreshShiftExpectedTx(tx, open.shift.id)
      await auditLog({ userId: session.id, action: "CREATE_MOVEMENT", entity: "Movement", entityId: movement.id, newData: { ...data, forceNegative }, tx })
      return { ok: true as const, movementId: movement.id }
    })

    if ("error" in result) return result
    revalidateAll()
    return result
  } catch (e: any) {
    return { ok: false as const, error: e?.message || "Error al registrar movimiento." }
  }
}

export async function createTransfer(_: any, formData: FormData) {
  try {
    const session = await requireAuth()
    const parsed = transferSchema.safeParse({
      date: formData.get("date"),
      fromAccountId: formData.get("fromAccountId"),
      toAccountId: formData.get("toAccountId"),
      amount: num(formData.get("amount")),
      reason: optStr(formData.get("reason")),
    })
    if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message || "Datos inválidos." }
    const data = parsed.data
    if (data.fromAccountId === data.toAccountId) return { ok: false as const, error: "Origen y destino deben ser diferentes." }
    const forceNegative = formData.get("forceNegative") === "true"

    const result = await db.$transaction(async (tx) => {
      const open = await ensureOpenShiftTx(tx, data.date, session.id)
      if ("error" in open) return { ok: false as const, error: open.error }

      const [from, to] = await Promise.all([
        tx.account.findUnique({ where: { id: data.fromAccountId } }),
        tx.account.findUnique({ where: { id: data.toAccountId } }),
      ])
      if (!from || !to || !from.active || !to.active) return { ok: false as const, error: "Cuenta inválida." as const }
      if (Number(from.balance) < data.amount) {
        if (!forceNegative) return { ok: false as const, error: `Saldo insuficiente en ${from.name}.`, needsForce: true as const }
        const denied = await assertForceNegativeAllowed(tx, session, from.name, data.amount, "createTransfer")
        if (denied) return denied
      }

      const transfer = await tx.transfer.create({ data: { ...data, reason: data.reason || null, createdByUserId: session.id } })
      await tx.account.update({ where: { id: from.id }, data: { balance: { decrement: data.amount } } })
      await tx.account.update({ where: { id: to.id }, data: { balance: { increment: data.amount } } })
      const time = new Date().toTimeString().slice(0, 5)
      const base = { date: startOfDayTz(data.date), time, category: "Transferencia", amount: data.amount, status: "VALID" as const, createdByUserId: session.id, shiftId: open.shift.id, transferId: transfer.id }
      await tx.movement.create({ data: { ...base, type: "TRANSFER_OUT", accountId: from.id, method: from.type, description: `Transferencia a ${to.name}${data.reason ? `: ${data.reason}` : ""}` } })
      await tx.movement.create({ data: { ...base, type: "TRANSFER_IN", accountId: to.id, method: to.type, description: `Transferencia desde ${from.name}${data.reason ? `: ${data.reason}` : ""}` } })
      await refreshShiftExpectedTx(tx, open.shift.id)
      await auditLog({ userId: session.id, action: "CREATE_TRANSFER", entity: "Transfer", entityId: transfer.id, newData: { ...data, forceNegative }, tx })
      return { ok: true as const }
    })

    if ("error" in result) return result
    revalidateAll()
    return result
  } catch (e: any) {
    return { ok: false as const, error: e?.message || "Error al transferir." }
  }
}

export async function addCashInjection(_: any, formData: FormData) {
  try {
    const session = await requireAuth()
    const parsed = z.object({
      accountType: z.enum(["CASH", "YAPE"]).default("CASH"),
      amount: z.number().finite().positive("El monto debe ser mayor a 0"),
      note: z.string().max(140).optional(),
    }).safeParse({
      accountType: str(formData.get("accountType") || "CASH"),
      amount: num(formData.get("amount")),
      note: optStr(formData.get("note")),
    })
    if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message || "Datos inválidos." }
    const { accountType, amount, note } = parsed.data
    const now = new Date()

    const result = await db.$transaction(async (tx) => {
      const open = await ensureOpenShiftTx(tx, now, session.id)
      if ("error" in open) return { ok: false as const, error: open.error }

      const account = await tx.account.findFirst({ where: { type: accountType, active: true } })
      if (!account) return { ok: false as const, error: "Cuenta no encontrada." as const }

      const movement = await tx.movement.create({
        data: {
          date: startOfDayTz(now),
          time: now.toTimeString().slice(0, 5),
          type: "INCOME",
          accountId: account.id,
          method: account.type,
          category: "Reposición de caja",
          amount,
          description: note || `Ingreso directo a ${account.name}`,
          status: "VALID",
          createdByUserId: session.id,
          shiftId: open.shift.id,
        },
      })
      await tx.account.update({ where: { id: account.id }, data: { balance: { increment: amount } } })
      await refreshShiftExpectedTx(tx, open.shift.id)
      await auditLog({ userId: session.id, action: "CASH_INJECTION", entity: "Movement", entityId: movement.id, newData: { accountType, amount, note }, tx })
      return { ok: true as const }
    })

    if ("error" in result) return result
    revalidateAll()
    return result
  } catch (e: any) {
    return { ok: false as const, error: e?.message || "Error al agregar dinero a caja." }
  }
}

export async function createSaleSummary(_: any, formData: FormData) {
  try {
    const session = await requireAuth()
    const parsed = saleSchema.safeParse({
      date: formData.get("date"),
      totalSales: num(formData.get("totalSales")),
      cashSales: num(formData.get("cashSales") || 0),
      yapeSales: num(formData.get("yapeSales") || 0),
      otherSales: num(formData.get("otherSales") || 0),
      creditSales: num(formData.get("creditSales") || 0),
      notes: optStr(formData.get("notes")),
    })
    if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message || "Datos inválidos." }
    const data = parsed.data
    const sum = Number((data.cashSales + data.yapeSales + data.otherSales + data.creditSales).toFixed(2))
    const posTotal = num(formData.get("posTotal") || 0)
    if (Number.isFinite(posTotal) && posTotal > 0 && Math.abs(posTotal - sum) > 0.01) {
      return { ok: false as const, error: `El POS dice ${posTotal.toFixed(2)} pero la suma da ${sum.toFixed(2)}. Diferencia: ${Math.abs(posTotal - sum).toFixed(2)}. Revisa efectivo (${data.cashSales.toFixed(2)}), Yape (${data.yapeSales.toFixed(2)}) o fiado (${data.creditSales.toFixed(2)}).` }
    }

    const result = await db.$transaction(async (tx) => {
      const open = await ensureOpenShiftTx(tx, data.date, session.id)
      if ("error" in open) return { ok: false as const, error: open.error }

      const [cash, yape] = await Promise.all([
        tx.account.findFirst({ where: { type: "CASH", active: true } }),
        tx.account.findFirst({ where: { type: "YAPE", active: true } }),
      ])
      if (!cash || !yape) return { ok: false as const, error: "Cuentas no configuradas." as const }

      const existing = await tx.saleSummary.findFirst({
        where: { date: { gte: startOfDayTz(data.date), lte: endOfDayTz(data.date) } },
        orderBy: { createdAt: "desc" },
      })
      if (existing) {
        const oldMovs = await tx.movement.findMany({ where: { reference: existing.id, status: "VALID" } })
        for (const m of oldMovs) {
          const oldSign = movementSign(m.type)
          if (oldSign !== 0) {
            await tx.account.update({ where: { id: m.accountId }, data: { balance: { decrement: oldSign * Number(m.amount) } } })
          }
          await tx.movement.update({
            where: { id: m.id },
            data: {
              status: "VOIDED",
              description: `${m.description || ""} [ANULADO: reemplazado por nuevo cuadre]`.trim(),
              updatedByUserId: session.id,
            },
          })
        }
        await tx.saleSummary.update({
          where: { id: existing.id },
          data: { notes: `${existing.notes ? existing.notes + " | " : ""}Reemplazado por un nuevo cuadre` },
        })
      }

      const s = await tx.saleSummary.create({ data: { ...data, totalSales: sum, notes: data.notes || null, createdByUserId: session.id } })
      const time = new Date().toTimeString().slice(0, 5)
      const base = { date: startOfDayTz(data.date), time, type: "INCOME" as const, category: "Venta", status: "VALID" as const, createdByUserId: session.id, shiftId: open.shift.id, reference: s.id, description: "Venta consolidada del día" }
      if (data.cashSales > 0) {
        await tx.movement.create({ data: { ...base, accountId: cash.id, method: "CASH", amount: data.cashSales } })
        await tx.account.update({ where: { id: cash.id }, data: { balance: { increment: data.cashSales } } })
      }
      if (data.yapeSales > 0) {
        await tx.movement.create({ data: { ...base, accountId: yape.id, method: "YAPE", amount: data.yapeSales } })
        await tx.account.update({ where: { id: yape.id }, data: { balance: { increment: data.yapeSales } } })
      }
      if (data.otherSales > 0) {
        await tx.movement.create({ data: { ...base, accountId: cash.id, method: "OTHER", amount: data.otherSales, description: "Venta consolidada (otros métodos)" } })
        await tx.account.update({ where: { id: cash.id }, data: { balance: { increment: data.otherSales } } })
      }
      if (data.creditSales > 0) {
        await tx.movement.create({ data: { ...base, type: "CREDIT_SALE", accountId: cash.id, method: "OTHER", category: "Fiado", amount: data.creditSales, description: "Venta fiada del día (por cobrar)" } })
      }

      await refreshShiftExpectedTx(tx, open.shift.id)
      await auditLog({ userId: session.id, action: "CREATE_SALE_SUMMARY", entity: "SaleSummary", entityId: s.id, newData: { ...data, totalSales: sum }, tx })
      return { ok: true as const }
    })

    if ("error" in result) return result
    revalidateAll()
    return result
  } catch (e: any) {
    const msg = String(e?.message || "")
    if (msg.includes("Unknown argument") || msg.includes("Invalid `prisma")) {
      return { ok: false as const, error: "Error interno al guardar ventas. Actualiza la app o revisa los datos." }
    }
    return { ok: false as const, error: msg || "Error al guardar ventas." }
  }
}

export async function voidMovement(_: any, formData: FormData) {
  try {
    const session = await requireAuth()
    const parsed = voidMovementSchema.safeParse({
      id: str(formData.get("id")),
      motive: str(formData.get("motive")),
    })
    if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message || "Datos inválidos." }
    const { id, motive } = parsed.data

    const result = await db.$transaction(async (tx) => {
      const movement = await tx.movement.findUnique({ where: { id }, include: { shift: true } })
      if (!movement) return { ok: false as const, error: "Movimiento no encontrado." as const }
      if (movement.status !== "VALID") return { ok: false as const, error: "El movimiento ya no está válido." as const }
      if (movement.type === "OPENING") return { ok: false as const, error: "La apertura no se anula. Corrígela en Correcciones." as const }
      if (movement.shift?.status === "CLOSED") return { ok: false as const, error: "El día está cerrado. Usa un ajuste auditado." as const }

      const targets = movement.transferId
        ? await tx.movement.findMany({ where: { transferId: movement.transferId, status: "VALID" } })
        : [movement]

      for (const m of targets) {
        const sign = movementSign(m.type)
        await tx.movement.update({
          where: { id: m.id },
          data: {
            status: "VOIDED",
            description: `${m.description || ""} [ANULADO: ${motive}]`.trim(),
            updatedByUserId: session.id,
          },
        })
        if (sign !== 0) {
          await tx.account.update({ where: { id: m.accountId }, data: { balance: { decrement: sign * Number(m.amount) } } })
        }
      }

      if (movement.shiftId) await refreshShiftExpectedTx(tx, movement.shiftId)
      await auditLog({ userId: session.id, action: "VOID_MOVEMENT", entity: "Movement", entityId: id, previousData: { status: movement.status, transferId: movement.transferId }, newData: { status: "VOIDED", motive, voidedMovements: targets.length }, tx })
      return { ok: true as const }
    })

    if ("error" in result) return result
    revalidateAll()
    return result
  } catch (e: any) {
    return { ok: false as const, error: e?.message || "Error al anular." }
  }
}

export async function updateConfig(_: any, formData: FormData) {
  try {
    const session = await requireAdmin()
    const configInput = {
      business_name: formData.get("business_name"),
      currency_symbol: formData.get("currency_symbol"),
      timezone: formData.get("timezone"),
      min_cash_limit: formData.get("min_cash_limit"),
    }
    const parsedConfig = z.object({
      business_name: z.string().max(120).optional(),
      currency_symbol: z.string().max(10).optional(),
      timezone: z.string().max(60).optional(),
      min_cash_limit: z.string().max(30).optional(),
    }).safeParse({
      business_name: configInput.business_name === null ? undefined : String(configInput.business_name),
      currency_symbol: configInput.currency_symbol === null ? undefined : String(configInput.currency_symbol),
      timezone: configInput.timezone === null ? undefined : String(configInput.timezone),
      min_cash_limit: configInput.min_cash_limit === null ? undefined : String(configInput.min_cash_limit),
    })
    if (!parsedConfig.success) return { ok: false as const, error: parsedConfig.error.issues[0]?.message || "Datos inválidos." }
    const entries = ["business_name", "currency_symbol", "timezone", "min_cash_limit"] as const
    const updated: Record<string, string> = {}
    await db.$transaction(async (tx) => {
      for (const key of entries) {
        const val = formData.get(key)
        if (val !== null) {
          const str = String(val)
          await tx.config.upsert({ where: { key }, update: { value: str }, create: { key, value: str } })
          updated[key] = str
        }
      }
      await auditLog({ userId: session.id, action: "UPDATE_CONFIG", entity: "Config", newData: updated, tx })
    })
    revalidateAll()
    return { ok: true }
  } catch (e: any) {
    return { ok: false as const, error: e?.message || "Error al guardar configuración." }
  }
}

export async function createUser(_: any, formData: FormData) {
  try {
    const session = await requireAdmin()
    const parsed = z.object({
      name: z.string().trim().min(1, "Nombre requerido"),
      email: z.string().trim().toLowerCase().email("Correo inválido"),
      password: z.string().min(8, "Contraseña (mín. 8) requerida"),
      role: z.enum(["ADMIN", "OPERATOR"]),
    }).safeParse({
      name: formData.get("name"),
      email: formData.get("email"),
      password: formData.get("password"),
      role: formData.get("role") || "OPERATOR",
    })
    if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message || "Datos inválidos." }
    const { name, email, password, role } = parsed.data
    const exists = await db.user.findUnique({ where: { email } })
    if (exists) return { ok: false as const, error: "Ya existe un usuario con ese correo." }
    const passwordHash = await bcrypt.hash(password, 10)
    const created = await db.user.create({ data: { name, email, passwordHash, role } })
    await auditLog({ userId: session.id, action: "CREATE_USER", entity: "User", entityId: created.id, newData: { email, role } })
    revalidateAll()
    return { ok: true }
  } catch (e: any) {
    return { ok: false as const, error: e?.message || "Error al crear usuario." }
  }
}

export async function deleteUser(_: any, formData: FormData) {
  try {
    const session = await requireAdmin()
    const parsed = z.object({ id: z.string().min(1, "ID requerido") }).safeParse({ id: formData.get("id") })
    if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message || "Datos inválidos." }
    const { id } = parsed.data
    if (id === session.id) return { ok: false as const, error: "No puedes eliminar tu propio usuario." }
    const target = await db.user.findUnique({ where: { id }, select: { id: true, email: true, role: true } })
    if (!target) return { ok: false as const, error: "Usuario no encontrado." }
    if (target.role === "ADMIN") {
      const admins = await db.user.count({ where: { role: "ADMIN", active: true } })
      if (admins <= 1) return { ok: false as const, error: "No puedes eliminar el último administrador." }
    }
    try {
      await db.user.delete({ where: { id } })
      await auditLog({ userId: session.id, action: "DELETE_USER", entity: "User", entityId: id, previousData: { email: target.email, role: target.role } })
      revalidateAll()
      return { ok: true as const, deactivated: false }
    } catch (delErr: any) {
      if (delErr?.code === "P2003" || String(delErr?.message || "").includes("Foreign key")) {
        await db.user.update({ where: { id }, data: { active: false } })
        await auditLog({ userId: session.id, action: "DEACTIVATE_USER", entity: "User", entityId: id, previousData: { email: target.email, role: target.role } })
        revalidateAll()
        return { ok: true as const, deactivated: true }
      }
      throw delErr
    }
  } catch (e: any) {
    return { ok: false as const, error: e?.message || "Error al eliminar usuario." }
  }
}

export async function updateProfile(_: any, formData: FormData) {
  try {
    const session = await requireAuth()
    const parsed = updateProfileSchema.safeParse({
      name: formData.get("name"),
      bio: formData.get("bio"),
      avatarUrl: formData.get("avatarUrl"),
      bannerUrl: formData.get("bannerUrl"),
    })
    if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message || "Datos inválidos." }
    const { name, bio, avatarUrl, bannerUrl } = parsed.data
    await db.user.update({
      where: { id: session.id },
      data: { name, bio: bio || null, avatarUrl: avatarUrl || null, bannerUrl: bannerUrl || null },
    })
    revalidateAll()
    return { ok: true }
  } catch (e: any) {
    return { ok: false as const, error: e?.message || "Error al actualizar perfil." }
  }
}

export async function createCreditSale(_: any, formData: FormData) {
  try {
    const session = await requireAuth()
    const parsed = creditSaleSchema.safeParse({
      date: str(formData.get("date")),
      amount: num(formData.get("amount")),
      description: optStr(formData.get("description")),
    })
    if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message || "Datos inválidos." }
    const { date, amount, description } = parsed.data

    const result = await db.$transaction(async (tx) => {
      const open = await ensureOpenShiftTx(tx, date, session.id)
      if ("error" in open) return { ok: false as const, error: open.error }

      const cash = await tx.account.findFirst({ where: { type: "CASH", active: true } })
      if (!cash) return { ok: false as const, error: "Cuenta efectivo no encontrada." as const }

      const movement = await tx.movement.create({
        data: {
          date: startOfDayTz(date),
          time: new Date().toTimeString().slice(0, 5),
          type: "CREDIT_SALE",
          accountId: cash.id,
          method: "OTHER",
          category: "Fiado",
          amount,
          description: description || "Venta a crédito",
          status: "VALID",
          createdByUserId: session.id,
          shiftId: open.shift.id,
        },
      })
      await refreshShiftExpectedTx(tx, open.shift.id)
      await auditLog({ userId: session.id, action: "CREATE_CREDIT_SALE", entity: "Movement", entityId: movement.id, newData: { amount, shiftId: open.shift.id }, tx })
      return { ok: true as const }
    })

    if ("error" in result) return result
    revalidateAll()
    return result
  } catch (e: any) {
    return { ok: false as const, error: e?.message || "Error al registrar fiado." }
  }
}

export async function createCreditCollection(_: any, formData: FormData) {
  try {
    const session = await requireAuth()
    const accountRaw = str(formData.get("accountId") || "cash")
    const parsed = creditCollectionSchema.safeParse({
      date: str(formData.get("date")),
      amount: num(formData.get("amount")),
      accountId: accountRaw,
      description: optStr(formData.get("description")),
    })
    if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message || "Datos inválidos." }
    const { date, amount, description } = parsed.data

    const result = await db.$transaction(async (tx) => {
      const open = await ensureOpenShiftTx(tx, date, session.id)
      if ("error" in open) return { ok: false as const, error: open.error }

      const account = accountRaw === "cash" || accountRaw === "yape"
        ? await tx.account.findFirst({ where: { type: accountRaw === "yape" ? "YAPE" : "CASH", active: true } })
        : await tx.account.findUnique({ where: { id: accountRaw } })
      if (!account || !account.active) return { ok: false as const, error: "Cuenta inválida." as const }

      const movement = await tx.movement.create({
        data: {
          date: startOfDayTz(date),
          time: new Date().toTimeString().slice(0, 5),
          type: "CREDIT_COLLECTION",
          accountId: account.id,
          method: account.type === "YAPE" ? "YAPE" : "CASH",
          category: "Cobro fiado",
          amount,
          description: description || "Cobro de deuda",
          status: "VALID",
          createdByUserId: session.id,
          shiftId: open.shift.id,
        },
      })
      await tx.account.update({ where: { id: account.id }, data: { balance: { increment: amount } } })
      await refreshShiftExpectedTx(tx, open.shift.id)
      await auditLog({ userId: session.id, action: "CREATE_CREDIT_COLLECTION", entity: "Movement", entityId: movement.id, newData: { amount, accountId: account.id, shiftId: open.shift.id }, tx })
      return { ok: true as const }
    })

    if ("error" in result) return result
    revalidateAll()
    return result
  } catch (e: any) {
    return { ok: false as const, error: e?.message || "Error al registrar cobro." }
  }
}
