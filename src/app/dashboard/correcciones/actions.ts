"use server"

// Correcciones auditadas para administradores.
// Regla: nada se reescribe en silencio. Todo deja rastro en AuditLog.
// - Turno ABIERTO  -> se corrige el original (anulado + reemplazo) o se borra el día completo.
// - Turno CERRADO  -> no se toca la historia: se crea un AJUSTE firmado en el turno abierto.

import { db } from "@/lib/db"
import { requireAdmin, auditLog } from "@/lib/auth"
import { startOfDayTz } from "@/lib/format"
import { computeExpectedBalances } from "@/lib/finance"
import { revalidatePath } from "next/cache"

function revalidateAll() {
  ;[
    "/dashboard",
    "/dashboard/correcciones",
    "/dashboard/registro",
    "/dashboard/movimientos",
    "/dashboard/ventas",
    "/dashboard/gastos",
    "/dashboard/transferencias",
    "/dashboard/cierre",
    "/dashboard/estadisticas",
    "/dashboard/historial",
    "/dashboard/diario",
  ].forEach((p) => revalidatePath(p))
}

function movementSign(type: string) {
  if (["INCOME", "TRANSFER_IN", "ADJUSTMENT", "CREDIT_COLLECTION"].includes(type)) return 1
  if (["EXPENSE", "WITHDRAWAL", "TRANSFER_OUT"].includes(type)) return -1
  return 0
}

async function refreshShiftExpected(shiftId: string) {
  const { expectedCash, expectedYape, expectedReceivable } = await computeExpectedBalances(shiftId)
  await db.shift.update({
    where: { id: shiftId },
    data: {
      expectedCashBalance: expectedCash,
      expectedYapeBalance: expectedYape,
      expectedReceivableBalance: expectedReceivable,
    } as any,
  })
}

async function getOpenShiftFor(date: Date) {
  return db.shift.findFirst({
    where: { status: "OPEN", date: { gte: startOfDayTz(date) } },
    orderBy: { date: "desc" },
  })
}

function parseAmount(raw: FormDataEntryValue | null): number {
  const n = Number(String(raw ?? "").replace(",", "."))
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN
}

/* ------------------------------------------------------------------ */
/* 1. Corregir un movimiento del día abierto                           */
/* ------------------------------------------------------------------ */

export async function correctMovement(_: any, formData: FormData) {
  try {
    const session = await requireAdmin()
    const id = String(formData.get("id") || "")
    const motive = String(formData.get("motive") || "").trim()
    const amount = parseAmount(formData.get("amount"))
    const category = String(formData.get("category") || "").trim()
    const description = String(formData.get("description") || "").trim()

    if (!motive) return { error: "El motivo de la corrección es obligatorio." }
    if (!Number.isFinite(amount) || amount <= 0) return { error: "Monto inválido." }
    if (!category) return { error: "La categoría es obligatoria." }

    const original = await db.movement.findUnique({ where: { id }, include: { shift: true } })
    if (!original) return { error: "Movimiento no encontrado." }
    if (original.status !== "VALID") return { error: "Este movimiento ya fue anulado o corregido." }
    if (["OPENING", "CLOSING"].includes(original.type)) {
      return { error: "La apertura no se corrige aquí. Usa «Corregir apertura»." }
    }
    if (["TRANSFER_IN", "TRANSFER_OUT"].includes(original.type)) {
      return { error: "Una transferencia se anula completa, no se corrige por partes." }
    }
    if (!original.shift) return { error: "El movimiento no pertenece a una caja." }
    if (original.shift.status !== "OPEN") {
      return { error: "El día ya está cerrado. Usa «Ajuste auditado» para no alterar la historia." }
    }

    if (original.reference) {
      return { error: "Este movimiento viene de un cuadre de ventas. Corrígelo volviendo a guardar «Ventas del día»." }
    }

    const sign = movementSign(original.type)
    if (sign === 0) return { error: "Este tipo de movimiento no se corrige aquí." }

    const oldAmount = Number(original.amount)

    const created = await db.$transaction(async (tx) => {
      await tx.movement.update({
        where: { id },
        data: {
          status: "ADJUSTED",
          description: `${original.description || ""} [CORREGIDO: ${motive}]`.trim(),
          updatedByUserId: session.id,
        },
      })
      // Revertir el efecto del original
      await tx.account.update({
        where: { id: original.accountId },
        data: { balance: { decrement: sign * oldAmount } },
      })
      // Crear el reemplazo con los datos correctos. El vínculo va en reference: "corr:<id>".
      const replacement = await tx.movement.create({
        data: {
          date: original.date,
          time: original.time,
          type: original.type,
          accountId: original.accountId,
          method: original.method,
          category,
          amount,
          description: description || original.description,
          status: "VALID",
          reference: `corr:${original.id}`,
          createdByUserId: session.id,
          shiftId: original.shiftId,
        },
      })
      await tx.account.update({
        where: { id: original.accountId },
        data: { balance: { increment: sign * amount } },
      })
      return replacement
    })

    await refreshShiftExpected(original.shiftId!)
    await auditLog({
      userId: session.id,
      action: "CORRECT_MOVEMENT",
      entity: "Movement",
      entityId: id,
      previousData: { type: original.type, amount: oldAmount, category: original.category, description: original.description },
      newData: { replacementId: created.id, amount, category, description, motive },
    })
    revalidateAll()
    return { ok: true, message: `Corregido: ${oldAmount} → ${amount}.` }
  } catch (e: any) {
    return { error: e?.message || "Error al corregir el movimiento." }
  }
}

/* ------------------------------------------------------------------ */
/* 2. Corregir la apertura del día (saldos iniciales declarados)        */
/* ------------------------------------------------------------------ */

export async function correctOpening(_: any, formData: FormData) {
  try {
    const session = await requireAdmin()
    const shiftId = String(formData.get("shiftId") || "")
    const motive = String(formData.get("motive") || "").trim()
    const cash = parseAmount(formData.get("openingCashBalance"))
    const yape = parseAmount(formData.get("openingYapeBalance"))
    const receivable = parseAmount(formData.get("openingReceivableBalance"))

    if (!motive) return { error: "El motivo es obligatorio." }
    if (!Number.isFinite(cash) || cash < 0) return { error: "Efectivo inicial inválido." }
    if (!Number.isFinite(yape) || yape < 0) return { error: "Yape inicial inválido." }
    if (!Number.isFinite(receivable) || receivable < 0) return { error: "Por cobrar inicial inválido." }

    const shift = await db.shift.findUnique({ where: { id: shiftId } })
    if (!shift) return { error: "Caja no encontrada." }
    if (shift.status !== "OPEN") return { error: "Solo se corrige la apertura de una caja abierta." }

    const before = {
      cash: Number(shift.openingCashBalance),
      yape: Number(shift.openingYapeBalance),
      receivable: Number((shift as any).openingReceivableBalance ?? 0),
    }

    const cashAcc = await db.account.findFirst({ where: { type: "CASH", active: true } })
    const yapeAcc = await db.account.findFirst({ where: { type: "YAPE", active: true } })

    await db.$transaction(async (tx) => {
      await tx.shift.update({
        where: { id: shiftId },
        data: {
          openingCashBalance: cash,
          openingYapeBalance: yape,
          openingReceivableBalance: receivable,
          expectedReceivableBalance: receivable,
        } as any,
      })
      // El movimiento de apertura debe reflejar el monto declarado
      const openingMov = await tx.movement.findFirst({
        where: { shiftId, type: "OPENING", status: "VALID" },
      })
      if (openingMov) {
        await tx.movement.update({ where: { id: openingMov.id }, data: { amount: cash } })
      }
    })

    // Fuera de la transacción: computeExpectedBalances lee la cabecera ya confirmada.
    const { expectedCash, expectedYape, expectedReceivable } = await computeExpectedBalances(shiftId)
    await db.shift.update({
      where: { id: shiftId },
      data: {
        expectedCashBalance: expectedCash,
        expectedYapeBalance: expectedYape,
        expectedReceivableBalance: expectedReceivable,
      } as any,
    })
    // El saldo corriente se sincroniza con el esperado (la apertura es la base)
    if (cashAcc) await db.account.update({ where: { id: cashAcc.id }, data: { balance: expectedCash } })
    if (yapeAcc) await db.account.update({ where: { id: yapeAcc.id }, data: { balance: expectedYape } })

    await auditLog({
      userId: session.id,
      action: "CORRECT_OPENING",
      entity: "Shift",
      entityId: shiftId,
      previousData: before,
      newData: { cash, yape, receivable, motive },
    })
    revalidateAll()
    return { ok: true, message: "Apertura corregida y saldos recalculados." }
  } catch (e: any) {
    return { error: e?.message || "Error al corregir la apertura." }
  }
}

/* ------------------------------------------------------------------ */
/* 3. Ajuste auditado (día cerrado o cualquier descuadre puntual)       */
/* ------------------------------------------------------------------ */

export async function createAdjustment(_: any, formData: FormData) {
  try {
    const session = await requireAdmin()
    const direction = String(formData.get("direction") || "in") // in = suma, out = resta
    const accountRaw = String(formData.get("accountId") || "cash")
    const amount = parseAmount(formData.get("amount"))
    const category = String(formData.get("category") || "Ajuste").trim() || "Ajuste"
    const motive = String(formData.get("motive") || "").trim()

    if (!motive) return { error: "El motivo del ajuste es obligatorio." }
    if (!Number.isFinite(amount) || amount <= 0) return { error: "Monto inválido." }

    const shift = await getOpenShiftFor(new Date())
    if (!shift) return { error: "No hay caja abierta. Abre la caja del día en Registro diario." }

    const account = accountRaw === "cash" || accountRaw === "yape"
      ? await db.account.findFirst({ where: { type: accountRaw === "yape" ? "YAPE" : "CASH", active: true } })
      : await db.account.findUnique({ where: { id: accountRaw } })
    if (!account) return { error: "Cuenta inválida." }

    const signed = direction === "out" ? -amount : amount

    const mov = await db.$transaction(async (tx) => {
      const m = await tx.movement.create({
        data: {
          date: shift.date,
          time: new Date().toTimeString().slice(0, 5),
          type: "ADJUSTMENT",
          accountId: account.id,
          method: account.type === "YAPE" ? "YAPE" : "CASH",
          category,
          amount: signed,
          description: `Ajuste auditado (${direction === "out" ? "resta" : "suma"}): ${motive}`,
          status: "VALID",
          createdByUserId: session.id,
          shiftId: shift.id,
        },
      })
      await tx.account.update({
        where: { id: account.id },
        data: { balance: { increment: signed } },
      })
      return m
    })

    await refreshShiftExpected(shift.id)
    await auditLog({
      userId: session.id,
      action: "CREATE_ADJUSTMENT",
      entity: "Movement",
      entityId: mov.id,
      newData: { signed, account: account.name, category, motive },
    })
    revalidateAll()
    return { ok: true, message: `Ajuste de ${signed > 0 ? "+" : ""}${signed} aplicado en ${account.name}.` }
  } catch (e: any) {
    return { error: e?.message || "Error al registrar el ajuste." }
  }
}

/* ------------------------------------------------------------------ */
/* 4. Borrar el día completo (solo caja abierta, con snapshot)          */
/* ------------------------------------------------------------------ */

export async function deleteDay(_: any, formData: FormData) {
  try {
    const session = await requireAdmin()
    const shiftId = String(formData.get("shiftId") || "")
    const motive = String(formData.get("motive") || "").trim()
    const confirm = String(formData.get("confirm") || "").trim().toUpperCase()

    if (confirm !== "BORRAR") return { error: "Escribe BORRAR para confirmar." }
    if (!motive) return { error: "El motivo es obligatorio." }

    const shift = await db.shift.findUnique({ where: { id: shiftId } })
    if (!shift) return { error: "Caja no encontrada." }
    if (shift.status !== "OPEN") return { error: "Solo se puede borrar un día que siga abierto." }

    const movements = await db.movement.findMany({ where: { shiftId }, include: { account: true } })
    const summaries = await db.saleSummary.findMany({
      where: { date: shift.date },
    })
    const transferIds = Array.from(new Set(movements.map((m) => m.transferId).filter(Boolean))) as string[]

    // Snapshot completo ANTES de borrar: si algo sale mal, aquí queda todo.
    await auditLog({
      userId: session.id,
      action: "DELETE_DAY",
      entity: "Shift",
      entityId: shiftId,
      previousData: {
        shift: {
          id: shift.id,
          date: shift.date,
          openingCash: Number(shift.openingCashBalance),
          openingYape: Number(shift.openingYapeBalance),
          openingReceivable: Number((shift as any).openingReceivableBalance ?? 0),
          notes: shift.notes,
        },
        movements: movements.map((m) => ({
          id: m.id,
          time: m.time,
          type: m.type,
          account: m.account.name,
          category: m.category,
          amount: Number(m.amount),
          description: m.description,
          status: m.status,
          transferId: m.transferId,
        })),
        saleSummaries: summaries.map((s) => ({
          id: s.id,
          total: Number(s.totalSales),
          cash: Number(s.cashSales),
          yape: Number(s.yapeSales),
          other: Number(s.otherSales),
          credit: Number(s.creditSales),
        })),
        motive,
      },
    })

    await db.$transaction(async (tx) => {
      // Deshacer el efecto de cada movimiento válido sobre su cuenta
      const perAccount = new Map<string, number>()
      for (const m of movements) {
        if (m.status !== "VALID") continue
        const sign = movementSign(m.type)
        if (sign === 0) continue
        perAccount.set(m.accountId, (perAccount.get(m.accountId) || 0) + sign * Number(m.amount))
      }
      for (const [accountId, delta] of Array.from(perAccount.entries())) {
        await tx.account.update({ where: { id: accountId }, data: { balance: { decrement: delta } } })
      }
      // Borrar el rastro operativo del día
      await tx.movement.deleteMany({ where: { shiftId } })
      if (transferIds.length) await tx.transfer.deleteMany({ where: { id: { in: transferIds } } })
      await tx.saleSummary.deleteMany({ where: { id: { in: summaries.map((s) => s.id) } } })
      await tx.shift.delete({ where: { id: shiftId } })
    })

    revalidateAll()
    return { ok: true, message: "Día borrado. El snapshot quedó en auditoría." }
  } catch (e: any) {
    return { error: e?.message || "Error al borrar el día." }
  }
}
