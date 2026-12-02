import { NextResponse } from "next/server"
import crypto from "crypto"
import { z } from "zod"
import { db } from "@/lib/db"

export const dynamic = "force-dynamic"

function unauthorized() {
  return NextResponse.json({ error: "No autorizado" }, { status: 401 })
}

function safeSecretEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

const syncSchema = z.object({
  users: z.array(z.object({
    id: z.string().min(1),
    name: z.string(),
    email: z.string().email(),
    passwordHash: z.string().min(1),
    role: z.enum(["ADMIN", "OPERATOR"]).optional(),
    active: z.boolean().optional(),
    avatarUrl: z.string().nullable().optional(),
  })).optional().default([]),
  walletConfig: z.string().nullable().optional(),
  accounts: z.array(z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    type: z.string().min(1),
    balance: z.number().finite(),
    active: z.boolean().optional(),
  })).optional().default([]),
  shifts: z.array(z.object({
    id: z.string().min(1),
    date: z.string(),
    status: z.string(),
    openingCash: z.number().finite().optional(),
    openingYape: z.number().finite().optional(),
    expectedCash: z.number().finite().optional(),
    expectedYape: z.number().finite().optional(),
    realCash: z.number().finite().nullable().optional(),
    realYape: z.number().finite().nullable().optional(),
    cashDiff: z.number().finite().nullable().optional(),
    yapeDiff: z.number().finite().nullable().optional(),
    openingReceivable: z.number().finite().optional(),
    expectedReceivable: z.number().finite().optional(),
    realReceivable: z.number().finite().nullable().optional(),
    receivableDiff: z.number().finite().nullable().optional(),
    notes: z.string().nullable().optional(),
    openedByUserId: z.string().nullable().optional(),
    closedByUserId: z.string().nullable().optional(),
    openedAt: z.string().nullable().optional(),
    closedAt: z.string().nullable().optional(),
  })).optional().default([]),
  transfers: z.array(z.object({
    id: z.string().min(1),
    date: z.string(),
    fromAccountId: z.string().min(1),
    toAccountId: z.string().min(1),
    amount: z.number().finite(),
    reason: z.string().nullable().optional(),
    createdByUserId: z.string().min(1),
    createdAt: z.string().nullable().optional(),
  })).optional().default([]),
  movements: z.array(z.object({
    id: z.string().min(1),
    date: z.string(),
    time: z.string().nullable().optional(),
    type: z.string(),
    accountId: z.string().nullable().optional(),
    method: z.string().nullable().optional(),
    category: z.string().nullable().optional(),
    amount: z.number().finite().optional(),
    description: z.string().nullable().optional(),
    status: z.string().optional(),
    reference: z.string().nullable().optional(),
    createdByUserId: z.string().nullable().optional(),
    shiftId: z.string().nullable().optional(),
    transferId: z.string().nullable().optional(),
    createdAt: z.string().nullable().optional(),
  })).optional().default([]),
  sales: z.array(z.object({
    id: z.string().min(1),
    date: z.string(),
    totalSales: z.number().finite().optional(),
    cashSales: z.number().finite().optional(),
    yapeSales: z.number().finite().optional(),
    otherSales: z.number().finite().optional(),
    creditSales: z.number().finite().optional(),
    notes: z.string().nullable().optional(),
    createdByUserId: z.string().nullable().optional(),
    createdAt: z.string().nullable().optional(),
  })).optional().default([]),
})

export async function POST(req: Request) {
  const secret = process.env.SYNC_SECRET
  const header = req.headers.get("x-sync-secret")
  if (!secret || !header || !safeSecretEqual(header, secret)) return unauthorized()

  let rawBody: unknown
  try { rawBody = await req.json() } catch { return NextResponse.json({ error: "JSON inválido" }, { status: 400 }) }

  const parsed = syncSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json({ error: "Payload de sincronización inválido" }, { status: 400 })
  }

  const { users, accounts, shifts, transfers, movements, sales, walletConfig } = parsed.data

  let synced = 0
  try {
    for (const u of users) {
      await db.user.upsert({
        where: { id: u.id },
        update: { name: u.name, email: u.email, passwordHash: u.passwordHash, role: u.role, active: !!u.active, ...(u.avatarUrl ? { avatarUrl: u.avatarUrl } : {}) },
        create: { id: u.id, name: u.name, email: u.email, passwordHash: u.passwordHash, role: u.role || "OPERATOR", active: !!u.active, avatarUrl: u.avatarUrl || null },
      })
      synced++
    }
    if (walletConfig) {
      await db.config.upsert({
        where: { key: "personal_wallet_v1" },
        update: { value: walletConfig },
        create: { key: "personal_wallet_v1", value: walletConfig },
      })
      synced++
    }

    for (const a of accounts) {
      await db.account.upsert({
        where: { id: a.id },
        update: { name: a.name, type: a.type, balance: a.balance, active: !!a.active },
        create: { id: a.id, name: a.name, type: a.type, balance: a.balance, active: !!a.active },
      })
      synced++
    }

    for (const s of shifts) {
      const data: any = {
        date: new Date(s.date), status: s.status,
        openingCashBalance: s.openingCash ?? 0, openingYapeBalance: s.openingYape ?? 0,
        expectedCashBalance: s.expectedCash ?? 0, expectedYapeBalance: s.expectedYape ?? 0,
        realCashBalance: s.realCash ?? null, realYapeBalance: s.realYape ?? null,
        cashDifference: s.cashDiff ?? null, yapeDifference: s.yapeDiff ?? null,
        openingReceivableBalance: s.openingReceivable ?? 0,
        expectedReceivableBalance: s.expectedReceivable ?? 0,
        realReceivableBalance: s.realReceivable ?? null,
        receivableDifference: s.receivableDiff ?? null,
        notes: s.notes ?? null,
        openedByUserId: s.openedByUserId ?? null, closedByUserId: s.closedByUserId ?? null,
        openedAt: s.openedAt ? new Date(s.openedAt) : new Date(),
        closedAt: s.closedAt ? new Date(s.closedAt) : null,
      }
      await db.shift.upsert({ where: { id: s.id }, update: data, create: { id: s.id, ...data } })
      synced++
    }

    const knownTransferIds = new Set<string>()
    for (const t of transfers) {
      const data: any = {
        date: new Date(t.date),
        fromAccountId: t.fromAccountId,
        toAccountId: t.toAccountId,
        amount: t.amount,
        reason: t.reason ?? null,
        createdByUserId: t.createdByUserId,
        createdAt: t.createdAt ? new Date(t.createdAt) : new Date(),
      }
      await db.transfer.upsert({ where: { id: t.id }, update: data, create: { id: t.id, ...data } })
      knownTransferIds.add(t.id)
      synced++
    }

    for (const m of movements) {
      let safeTransferId: string | null = m.transferId ?? null
      if (safeTransferId && !knownTransferIds.has(safeTransferId)) {
        const exists = await db.transfer.findUnique({ where: { id: safeTransferId }, select: { id: true } })
        if (!exists) safeTransferId = null
        else knownTransferIds.add(safeTransferId)
      }
      const data: any = {
        date: new Date(m.date), time: m.time ?? null, type: m.type,
        accountId: m.accountId ?? null, method: m.method ?? null, category: m.category ?? null,
        amount: m.amount ?? 0, description: m.description ?? null, status: m.status ?? "VALID",
        reference: m.reference ?? null, createdByUserId: m.createdByUserId ?? null,
        shiftId: m.shiftId ?? null, transferId: safeTransferId,
        createdAt: m.createdAt ? new Date(m.createdAt) : new Date(),
      }
      await db.movement.upsert({ where: { id: m.id }, update: data, create: { id: m.id, ...data } })
      synced++
    }

    for (const s of sales) {
      const data: any = {
        date: new Date(s.date),
        totalSales: s.totalSales ?? 0, cashSales: s.cashSales ?? 0, yapeSales: s.yapeSales ?? 0,
        otherSales: s.otherSales ?? 0, creditSales: s.creditSales ?? 0,
        notes: s.notes ?? null, createdByUserId: s.createdByUserId ?? null,
        createdAt: s.createdAt ? new Date(s.createdAt) : new Date(),
      }
      await db.saleSummary.upsert({ where: { id: s.id }, update: data, create: { id: s.id, ...data } })
      synced++
    }

    return NextResponse.json({ ok: true, synced })
  } catch (e) {
    console.error("Sync apply error:", e)
    return NextResponse.json({ ok: false, synced, error: "Error aplicando sync" }, { status: 500 })
  }
}