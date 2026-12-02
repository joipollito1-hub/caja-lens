// src/lib/sync.ts
import { getSupabase } from "./supabase"
import { db } from "./db"

export type SyncResult = { ok: boolean; synced: number; error?: string }

async function gatherPayload() {
  const [accounts, shifts, transfers, movements, sales, users, walletConfig] = await Promise.all([
    db.account.findMany(),
    db.shift.findMany(),
    db.transfer.findMany(),
    db.movement.findMany(),
    db.saleSummary.findMany(),
    db.user.findMany(),
    db.config.findUnique({ where: { key: "personal_wallet_v1" } }),
  ])
  return {
    users: users.map((u) => ({ id: u.id, name: u.name, email: u.email, passwordHash: u.passwordHash, role: u.role, active: u.active, avatarUrl: u.avatarUrl || null })),
    walletConfig: walletConfig?.value || null,
    accounts: accounts.map((a) => ({ id: a.id, name: a.name, type: a.type, balance: Number(a.balance), active: a.active, updatedAt: a.updatedAt.toISOString() })),
    shifts: shifts.map((s) => ({
      id: s.id, date: s.date.toISOString(), status: s.status,
      openingCash: Number(s.openingCashBalance), openingYape: Number(s.openingYapeBalance),
      expectedCash: Number(s.expectedCashBalance), expectedYape: Number(s.expectedYapeBalance),
      realCash: s.realCashBalance ? Number(s.realCashBalance) : null,
      realYape: s.realYapeBalance ? Number(s.realYapeBalance) : null,
      cashDiff: s.cashDifference ? Number(s.cashDifference) : null,
      yapeDiff: s.yapeDifference ? Number(s.yapeDifference) : null,
      openingReceivable: Number(s.openingReceivableBalance ?? 0),
      expectedReceivable: Number(s.expectedReceivableBalance ?? 0),
      realReceivable: s.realReceivableBalance ? Number(s.realReceivableBalance) : null,
      receivableDiff: s.receivableDifference ? Number(s.receivableDifference) : null,
      notes: s.notes, openedByUserId: s.openedByUserId, closedByUserId: s.closedByUserId,
      openedAt: s.openedAt.toISOString(), closedAt: s.closedAt?.toISOString() || null,
      updatedAt: s.updatedAt.toISOString(),
    })),
    transfers: transfers.map((t) => ({
      id: t.id,
      date: t.date.toISOString(),
      fromAccountId: t.fromAccountId,
      toAccountId: t.toAccountId,
      amount: Number(t.amount),
      reason: t.reason,
      createdByUserId: t.createdByUserId,
      createdAt: t.createdAt.toISOString(),
    })),
    movements: movements.map((m) => ({
      id: m.id, date: m.date.toISOString(), time: m.time, type: m.type,
      accountId: m.accountId, method: m.method, category: m.category,
      amount: Number(m.amount), description: m.description, status: m.status,
      reference: m.reference, createdByUserId: m.createdByUserId, shiftId: m.shiftId,
      transferId: m.transferId, createdAt: m.createdAt.toISOString(), updatedAt: m.updatedAt.toISOString(),
    })),
    sales: sales.map((s) => ({
      id: s.id, date: s.date.toISOString(), totalSales: Number(s.totalSales),
      cashSales: Number(s.cashSales), yapeSales: Number(s.yapeSales),
      otherSales: Number(s.otherSales), creditSales: Number(s.creditSales),
      notes: s.notes, createdByUserId: s.createdByUserId,
      createdAt: s.createdAt.toISOString(), updatedAt: s.updatedAt.toISOString(),
    })),
  }
}

export async function syncToCloud(): Promise<SyncResult> {
  const sb = getSupabase()
  if (!sb) return { ok: false, synced: 0, error: "Supabase no configurado" }
  let synced = 0
  try {
    const p = await gatherPayload()
    if (p.accounts.length) { const { error } = await sb.from("accounts").upsert(p.accounts.map(a => ({ id:a.id,name:a.name,type:a.type,balance:a.balance,active:a.active,updated_at:a.updatedAt })), { onConflict: "id" }); if (error) throw error; synced += p.accounts.length }
    if (p.shifts.length) { const { error } = await sb.from("shifts").upsert(p.shifts.map(s => ({ id:s.id,date:s.date,status:s.status,opening_cash:s.openingCash,opening_yape:s.openingYape,expected_cash:s.expectedCash,expected_yape:s.expectedYape,real_cash:s.realCash,real_yape:s.realYape,cash_diff:s.cashDiff,yape_diff:s.yapeDiff,opening_receivable:s.openingReceivable,expected_receivable:s.expectedReceivable,real_receivable:s.realReceivable,receivable_diff:s.receivableDiff,notes:s.notes,opened_by:s.openedByUserId,closed_by:s.closedByUserId,opened_at:s.openedAt,closed_at:s.closedAt,updated_at:s.updatedAt })), { onConflict: "id" }); if (error) throw error; synced += p.shifts.length }
    if (p.movements.length) { const { error } = await sb.from("movements").upsert(p.movements.map(m => ({ id:m.id,date:m.date,time:m.time,type:m.type,account_id:m.accountId,method:m.method,category:m.category,amount:m.amount,description:m.description,status:m.status,reference:m.reference,created_by:m.createdByUserId,shift_id:m.shiftId,transfer_id:m.transferId,created_at:m.createdAt,updated_at:m.updatedAt })), { onConflict: "id" }); if (error) throw error; synced += p.movements.length }
    if (p.sales.length) { const { error } = await sb.from("sale_summaries").upsert(p.sales.map(s => ({ id:s.id,date:s.date,total_sales:s.totalSales,cash_sales:s.cashSales,yape_sales:s.yapeSales,other_sales:s.otherSales,credit_sales:s.creditSales,notes:s.notes,created_by:s.createdByUserId,created_at:s.createdAt,updated_at:s.updatedAt })), { onConflict: "id" }); if (error) throw error; synced += p.sales.length }
    return { ok: true, synced }
  } catch (e: any) {
    return { ok: false, synced, error: e?.message || "Error de sincronizacion" }
  }
}

export async function syncToRemote(): Promise<SyncResult> {
  const url = process.env.SYNC_REMOTE_URL
  const secret = process.env.SYNC_SECRET
  if (!url || !secret) return { ok: false, synced: 0, error: "Sync remoto no configurado" }
  try {
    const payload = await gatherPayload()
    const res = await fetch(`${url.replace(/\/$/, "")}/api/web/sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-sync-secret": secret },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) return { ok: false, synced: 0, error: data?.error || `HTTP ${res.status}` }
    return { ok: true, synced: Number(data?.synced || 0) }
  } catch (e: any) {
    return { ok: false, synced: 0, error: e?.message || "Error sync remoto" }
  }
}

export async function syncAll(): Promise<{ cloud: SyncResult; remote: SyncResult }> {
  const [cloud, remote] = await Promise.all([syncToCloud(), syncToRemote()])
  return { cloud, remote }
}

export async function isOnline(): Promise<boolean> {
  try {
    const res = await fetch("https://www.google.com/generate_204", { method: "HEAD", signal: AbortSignal.timeout(5000) })
    return res.ok || res.status === 204
  } catch {
    return false
  }
}
