"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  payToCajaAction,
  takeFromCajaAction,
  addExternalWalletEntryAction,
  updateWalletBasesAction,
  reclassifyWithdrawalToStoreAction,
} from "@/app/dashboard/billetera/actions"
import {
  ArrowUpCircle,
  ArrowDownCircle,
  Calculator,
  Camera,
  CreditCard,
  History,
  Store,
  Wallet,
  CheckCircle2,
  AlertCircle,
} from "lucide-react"
import type { PersonalWalletEntry } from "@/lib/personal-wallet"

interface WithdrawalItem {
  id: string
  date: string
  time: string
  amount: number
  method: string
  category: string
  description: string | null
  isHistorical: boolean
}

interface StoreExpenseItem {
  id: string
  date: string
  amount: number
  method: string
  category: string
  description: string | null
}

interface Props {
  user: { id: string; name: string; email: string; avatarUrl: string | null }
  accounts: { cash: number; yape: number; total: number }
  summary: {
    baseCashDebt: number
    historicalWithdrawalsTotal: number
    priorDebtBeforeApp: number
    newWithdrawalsTotal: number
    cashDebtPayments: number
    externalCashAdds: number
    currentCashDebt: number
    currentCreditDebt: number
    combinedTotal: number
  }
  creditBase: number
  monthStats: { income: number; storeExpense: number; withdrawals: number }
  withdrawals: WithdrawalItem[]
  storeExpenses: StoreExpenseItem[]
  entries: PersonalWalletEntry[]
}

function fmtMoney(n: number) {
  const sign = n < 0 ? "-" : ""
  return `${sign}S/ ${Math.abs(n).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function fmtDateShort(iso: string) {
  try {
    return new Date(iso).toLocaleDateString("es-PE", { day: "2-digit", month: "2-digit", year: "numeric" })
  } catch {
    return iso.slice(0, 10)
  }
}

export function BilleteraClient({
  user,
  accounts,
  summary,
  creditBase,
  monthStats,
  withdrawals,
  storeExpenses,
  entries,
}: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl || "/images/kakaktito.jpg")
  const [tab, setTab] = useState<"pay" | "take" | "external" | "bases">("pay")
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null)

  // Pay form
  const [payTarget, setPayTarget] = useState<"CASH_DEBT" | "CREDIT_DEBT">("CASH_DEBT")
  const [payMethod, setPayMethod] = useState<"CASH" | "YAPE">("CASH")
  const [payAmount, setPayAmount] = useState("")
  const [payNote, setPayNote] = useState("")
  const [payAffectCaja, setPayAffectCaja] = useState(true)

  // Take form
  const [takeMethod, setTakeMethod] = useState<"CASH" | "YAPE">("CASH")
  const [takeAmount, setTakeAmount] = useState("")
  const [takeNote, setTakeNote] = useState("")

  // External form
  const [extKind, setExtKind] = useState<"EXTERNAL_CASH_ADD" | "EXTERNAL_CASH_PAY" | "CREDIT_ADD" | "CREDIT_PAY">("EXTERNAL_CASH_ADD")
  const [extAmount, setExtAmount] = useState("")
  const [extNote, setExtNote] = useState("")

  // Edit bases
  const [baseCashInput, setBaseCashInput] = useState(String(summary.baseCashDebt))
  const [baseCreditInput, setBaseCreditInput] = useState(String(creditBase))

  // Profit formula simulator
  const [simPay, setSimPay] = useState("50")
  const simVal = Math.max(0, Number(simPay) || 0)

  const monthStoreProfit = monthStats.income - monthStats.storeExpense
  const monthOwnerNet = monthStoreProfit - monthStats.withdrawals
  const totalStoreExpensesAll = storeExpenses.reduce((s, e) => s + e.amount, 0)

  const notify = (ok: boolean, msg: string) => {
    setFeedback({ ok, msg })
    if (ok) router.refresh()
  }

  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = async () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : ""
      if (!dataUrl) return
      const res = await fetch("/api/profile/avatar", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatarUrl: dataUrl }),
      })
      if (res.ok) {
        setAvatarUrl(dataUrl)
        notify(true, "Foto de perfil actualizada.")
      } else {
        const err = await res.json().catch(() => ({}))
        notify(false, err.error || "No se pudo subir la imagen.")
      }
    }
    reader.readAsDataURL(file)
  }

  function submitPay(e: React.FormEvent) {
    e.preventDefault()
    startTransition(async () => {
      const res = await payToCajaAction({
        target: payTarget,
        method: payMethod,
        amount: Number(payAmount),
        note: payNote,
        affectCaja: payTarget === "CASH_DEBT" ? true : payAffectCaja,
      })
      if (res.ok) {
        setPayAmount("")
        setPayNote("")
        notify(true, payTarget === "CASH_DEBT" || payAffectCaja ? "Abono registrado: bajó tu deuda y subió la Caja." : "Abono registrado en Crédito.")
      } else {
        notify(false, res.error)
      }
    })
  }

  function submitTake(e: React.FormEvent) {
    e.preventDefault()
    startTransition(async () => {
      const res = await takeFromCajaAction({
        method: takeMethod,
        amount: Number(takeAmount),
        note: takeNote,
      })
      if (res.ok) {
        setTakeAmount("")
        setTakeNote("")
        notify(true, "Retiro registrado: bajó la Caja y se sumó a tu deuda.")
      } else {
        notify(false, res.error)
      }
    })
  }

  function submitExternal(e: React.FormEvent) {
    e.preventDefault()
    startTransition(async () => {
      const res = await addExternalWalletEntryAction({
        kind: extKind,
        amount: Number(extAmount),
        note: extNote,
      })
      if (res.ok) {
        setExtAmount("")
        setExtNote("")
        notify(true, "Movimiento externo guardado (sin modificar Caja).")
      } else {
        notify(false, res.error)
      }
    })
  }

  function submitBases(e: React.FormEvent) {
    e.preventDefault()
    startTransition(async () => {
      const res = await updateWalletBasesAction({
        baseCashDebt: Number(baseCashInput),
        creditDebt: Number(baseCreditInput),
      })
      if (res.ok) notify(true, "Montos base actualizados.")
      else notify(false, res.error)
    })
  }

  function handleReclassify(movId: string) {
    startTransition(async () => {
      const res = await reclassifyWithdrawalToStoreAction({ movementId: movId, category: "Servicios" })
      if (res.ok) notify(true, "Movimiento pasado a Gastos de la Tienda (sin alterar el saldo de Caja).")
      else notify(false, res.error)
    })
  }

  return (
    <div className="space-y-6">
      {/* Perfil del dueño */}
      <Card className="bg-[#111114]/95 border-white/[0.08]">
        <CardContent className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="relative">
              <img
                src={avatarUrl}
                alt={user.name}
                className="w-16 h-16 rounded-2xl object-cover border border-white/15 bg-white/[0.04]"
              />
              <label className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-[#0A84FF] text-white flex items-center justify-center cursor-pointer shadow-lg hover:opacity-90 transition-opacity" title="Cambiar foto">
                <Camera className="w-3.5 h-3.5" />
                <input type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
              </label>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-semibold text-white tracking-tight">Mi Billetera · {user.name}</h1>
                <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#0A84FF]/15 text-[#0A84FF] border border-[#0A84FF]/30">
                  Solo dueño
                </span>
              </div>
              <p className="text-xs text-[#A3A3A3] mt-0.5">
                Control de tu deuda personal, crédito comparativo y enlace en tiempo real con Caja Lens.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-right">
            <div>
              <span className="text-[11px] text-[#737373] block">Caja actual (Efectivo + Yape)</span>
              <span className="text-base font-semibold text-[#10B981] tabular-nums">{fmtMoney(accounts.total)}</span>
              <span className="text-[11px] text-[#737373] block tabular-nums">
                Efec. {fmtMoney(accounts.cash)} · Yape {fmtMoney(accounts.yape)}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {feedback && (
        <div className={`rounded-xl border px-4 py-3 text-xs flex items-center gap-2 ${
          feedback.ok ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-rose-500/30 bg-rose-500/10 text-rose-300"
        }`}>
          {feedback.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{feedback.msg}</span>
        </div>
      )}

      {/* 3 Tarjetas principales estilo Apple Wallet / Aura Bank */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Deuda Principal - Metal Card */}
        <div className="wallet-smoke wallet-card-hover relative overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-[#1E222B] via-[#12141A] to-[#08090C] p-5 shadow-2xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-widest text-[#A1A1AA] flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-[#0A84FF]" /> Deuda Principal · Caja
              </span>
              <span className="text-[10px] text-[#71717A] tracking-widest">•••• EFEC</span>
            </div>
            <div className="mt-4 text-3xl font-semibold text-white tabular-nums tracking-tight">{fmtMoney(summary.currentCashDebt)}</div>
          </div>
          <div className="mt-4 rounded-xl bg-black/35 border border-white/[0.06] p-3 space-y-1.5 text-[11px]">
            <div className="flex justify-between text-[#A3A3A3]">
              <span>Base registrada (hasta activación):</span>
              <span className="tabular-nums text-white font-medium">{fmtMoney(summary.baseCashDebt)}</span>
            </div>
            <div className="flex justify-between text-[#737373] pl-2">
              <span>• Retiros en la app (histórico):</span>
              <span className="tabular-nums">{fmtMoney(summary.historicalWithdrawalsTotal)}</span>
            </div>
            <div className="flex justify-between text-[#737373] pl-2">
              <span>• Deuda anterior (antes de la app):</span>
              <span className="tabular-nums">{fmtMoney(summary.priorDebtBeforeApp)}</span>
            </div>
            <div className="border-t border-white/[0.06] pt-1.5 flex justify-between text-[#FF9F0A]">
              <span>+ Nuevos retiros desde activación:</span>
              <span className="tabular-nums">{fmtMoney(summary.newWithdrawalsTotal + summary.externalCashAdds)}</span>
            </div>
            <div className="flex justify-between text-[#30D158]">
              <span>− Abonos / pagos realizados:</span>
              <span className="tabular-nums">{fmtMoney(summary.cashDebtPayments)}</span>
            </div>
          </div>
        </div>

        {/* Deuda en Crédito - Gradient Wallet Card */}
        <div className="wallet-smoke wallet-smoke-amber wallet-card-hover relative overflow-hidden rounded-2xl border border-amber-400/20 bg-gradient-to-br from-[#2B2114] via-[#17130E] to-[#0B0907] p-5 shadow-2xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-widest text-amber-300/80 flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-[#FF9F0A]" /> Crédito · Comparativa
              </span>
              <span className="text-[10px] text-amber-200/40 tracking-widest">•••• CRED</span>
            </div>
            <div className="mt-4 text-3xl font-semibold text-[#FF9F0A] tabular-nums tracking-tight">{fmtMoney(summary.currentCreditDebt)}</div>
            <p className="mt-2 text-[11px] text-[#A1A1AA]">
              Apartado comparativo independiente. No altera tu deuda principal ni la caja, salvo cuando elijas abonar directo a caja.
            </p>
          </div>
          <div className="mt-4 rounded-xl bg-black/35 border border-white/[0.06] p-3 space-y-1.5 text-[11px]">
            <div className="flex justify-between text-[#A3A3A3]">
              <span>Referencia base crédito:</span>
              <span className="tabular-nums text-white">{fmtMoney(creditBase)}</span>
            </div>
            <div className="flex justify-between text-[#A3A3A3]">
              <span>Total ambas posiciones (ref.):</span>
              <span className="tabular-nums font-medium text-white">{fmtMoney(summary.combinedTotal)}</span>
            </div>
          </div>
        </div>

        {/* Fórmula rápida de ganancia - Emerald Metal Card */}
        <div className="wallet-smoke wallet-smoke-green wallet-card-hover relative overflow-hidden rounded-2xl border border-emerald-400/20 bg-gradient-to-br from-[#10241B] via-[#0F1714] to-[#080B0A] p-5 shadow-2xl flex flex-col justify-between">
          <div className="relative z-10 pb-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-widest text-emerald-300/80 flex items-center gap-1.5">
                <Calculator className="w-3.5 h-3.5 text-[#30D158]" /> Fórmula Ganancia (Mes)
              </span>
              <span className="text-[10px] text-emerald-200/40 tracking-widest">•••• NETO</span>
            </div>
          </div>
          <div className="relative z-10 space-y-2.5 text-[12px]">
            <div className="flex justify-between">
              <span className="text-[#A3A3A3]">Ventas del mes:</span>
              <span className="text-emerald-400 font-medium tabular-nums">{fmtMoney(monthStats.income)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#A3A3A3]">− Gastos de la tienda:</span>
              <span className="text-white tabular-nums">{fmtMoney(monthStats.storeExpense)}</span>
            </div>
            <div className="flex justify-between border-t border-white/[0.06] pt-1.5">
              <span className="text-[#E5E5E5] font-medium">= Ganancia del negocio:</span>
              <span className={`font-semibold tabular-nums ${monthStoreProfit >= 0 ? "text-emerald-400" : "text-[#0A84FF]"}`}>
                {fmtMoney(monthStoreProfit)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#A3A3A3]">− Tus retiros del mes:</span>
              <span className="text-amber-400 tabular-nums">{fmtMoney(monthStats.withdrawals)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#E5E5E5] font-medium">= Libre tras retiros:</span>
              <span className="text-white font-semibold tabular-nums">{fmtMoney(monthOwnerNet)}</span>
            </div>

            <div className="mt-2 pt-2 border-t border-white/[0.06] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#737373]">Simular abono hoy (S/):</span>
                <Input
                  type="number"
                  min="0"
                  step="0.1"
                  value={simPay}
                  onChange={(e) => setSimPay(e.target.value)}
                  className="h-7 w-24 text-right text-xs bg-black/40 border-white/10"
                />
              </div>
              <div className="flex justify-between text-[11px] text-[#A3A3A3]">
                <span>Deuda quedaría en: <strong className="text-white tabular-nums">{fmtMoney(Math.max(0, summary.currentCashDebt - simVal))}</strong></span>
                <span>Caja subiría a: <strong className="text-[#30D158] tabular-nums">{fmtMoney(accounts.total + simVal)}</strong></span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Acciones de Mi Billetera */}
      <Card className="bg-white/[0.035] backdrop-blur-2xl border-white/[0.08]">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant={tab === "pay" ? "default" : "outline"} onClick={() => setTab("pay")} className="text-xs">
              <ArrowUpCircle className="w-3.5 h-3.5 mr-1.5" /> Pagar / Subir a Caja
            </Button>
            <Button size="sm" variant={tab === "take" ? "default" : "outline"} onClick={() => setTab("take")} className="text-xs">
              <ArrowDownCircle className="w-3.5 h-3.5 mr-1.5" /> Sacar de Caja (Retiro)
            </Button>
            <Button size="sm" variant={tab === "external" ? "default" : "outline"} onClick={() => setTab("external")} className="text-xs">
              <Wallet className="w-3.5 h-3.5 mr-1.5" /> Registro externo (sin Caja)
            </Button>
            <Button size="sm" variant={tab === "bases" ? "default" : "outline"} onClick={() => setTab("bases")} className="text-xs">
              Ajustar montos base
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {tab === "pay" && (
            <form onSubmit={submitPay} className="grid gap-3 md:grid-cols-5 items-end">
              <div>
                <label className="text-[11px] text-[#A3A3A3] block mb-1">Abonar a</label>
                <select
                  value={payTarget}
                  onChange={(e) => setPayTarget(e.target.value as any)}
                  className="w-full h-9 rounded-md bg-black/50 border border-white/10 px-2.5 text-xs text-white"
                >
                  <option value="CASH_DEBT">Deuda Principal ({fmtMoney(summary.currentCashDebt)})</option>
                  <option value="CREDIT_DEBT">Deuda en Crédito ({fmtMoney(summary.currentCreditDebt)})</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] text-[#A3A3A3] block mb-1">Medio en Caja</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as any)}
                  className="w-full h-9 rounded-md bg-black/50 border border-white/10 px-2.5 text-xs text-white"
                >
                  <option value="CASH">Efectivo</option>
                  <option value="YAPE">Yape</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] text-[#A3A3A3] block mb-1">Monto (S/)</label>
                <Input type="number" step="0.01" min="0.01" required placeholder="10.00" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="h-9 bg-black/50 border-white/10 text-xs" />
              </div>
              <div>
                <label className="text-[11px] text-[#A3A3A3] block mb-1">Nota</label>
                <Input type="text" placeholder="Ej. Abono a caja" value={payNote} onChange={(e) => setPayNote(e.target.value)} className="h-9 bg-black/50 border-white/10 text-xs" />
              </div>
              <div className="space-y-1.5">
                {payTarget === "CREDIT_DEBT" && (
                  <label className="flex items-center gap-1.5 text-[11px] text-[#A3A3A3] cursor-pointer">
                    <input type="checkbox" checked={payAffectCaja} onChange={(e) => setPayAffectCaja(e.target.checked)} />
                    También subir dinero a Caja
                  </label>
                )}
                <Button type="submit" disabled={isPending} className="w-full h-9 text-xs bg-[#10B981] hover:bg-[#10B981]/90 text-black font-medium">
                  {isPending ? "Guardando..." : "Registrar abono"}
                </Button>
              </div>
            </form>
          )}

          {tab === "take" && (
            <form onSubmit={submitTake} className="grid gap-3 md:grid-cols-4 items-end">
              <div>
                <label className="text-[11px] text-[#A3A3A3] block mb-1">Sacar de</label>
                <select
                  value={takeMethod}
                  onChange={(e) => setTakeMethod(e.target.value as any)}
                  className="w-full h-9 rounded-md bg-black/50 border border-white/10 px-2.5 text-xs text-white"
                >
                  <option value="CASH">Efectivo (disp. {fmtMoney(accounts.cash)})</option>
                  <option value="YAPE">Yape (disp. {fmtMoney(accounts.yape)})</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] text-[#A3A3A3] block mb-1">Monto (S/)</label>
                <Input type="number" step="0.01" min="0.01" required placeholder="20.00" value={takeAmount} onChange={(e) => setTakeAmount(e.target.value)} className="h-9 bg-black/50 border-white/10 text-xs" />
              </div>
              <div>
                <label className="text-[11px] text-[#A3A3A3] block mb-1">Motivo</label>
                <Input type="text" placeholder="Uso personal..." value={takeNote} onChange={(e) => setTakeNote(e.target.value)} className="h-9 bg-black/50 border-white/10 text-xs" />
              </div>
              <Button type="submit" disabled={isPending} className="h-9 text-xs bg-[#0A84FF] hover:bg-[#0077ED] text-white font-medium">
                {isPending ? "Guardando..." : "Retirar y sumar a deuda"}
              </Button>
            </form>
          )}

          {tab === "external" && (
            <form onSubmit={submitExternal} className="grid gap-3 md:grid-cols-4 items-end">
              <div>
                <label className="text-[11px] text-[#A3A3A3] block mb-1">Tipo de movimiento</label>
                <select
                  value={extKind}
                  onChange={(e) => setExtKind(e.target.value as any)}
                  className="w-full h-9 rounded-md bg-black/50 border border-white/10 px-2.5 text-xs text-white"
                >
                  <option value="EXTERNAL_CASH_ADD">+ Sumar a Deuda Principal</option>
                  <option value="EXTERNAL_CASH_PAY">− Restar a Deuda Principal (pago externo)</option>
                  <option value="CREDIT_ADD">+ Sumar a Crédito</option>
                  <option value="CREDIT_PAY">− Restar a Crédito (pago externo)</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] text-[#A3A3A3] block mb-1">Monto (S/)</label>
                <Input type="number" step="0.01" min="0.01" required placeholder="15.00" value={extAmount} onChange={(e) => setExtAmount(e.target.value)} className="h-9 bg-black/50 border-white/10 text-xs" />
              </div>
              <div>
                <label className="text-[11px] text-[#A3A3A3] block mb-1">Descripción</label>
                <Input type="text" required placeholder="Detalle..." value={extNote} onChange={(e) => setExtNote(e.target.value)} className="h-9 bg-black/50 border-white/10 text-xs" />
              </div>
              <Button type="submit" disabled={isPending} variant="secondary" className="h-9 text-xs">
                {isPending ? "Guardando..." : "Guardar registro"}
              </Button>
            </form>
          )}

          {tab === "bases" && (
            <form onSubmit={submitBases} className="grid gap-3 md:grid-cols-3 items-end">
              <div>
                <label className="text-[11px] text-[#A3A3A3] block mb-1">Deuda Principal Base (S/)</label>
                <Input type="number" step="0.01" min="0" required value={baseCashInput} onChange={(e) => setBaseCashInput(e.target.value)} className="h-9 bg-black/50 border-white/10 text-xs" />
              </div>
              <div>
                <label className="text-[11px] text-[#A3A3A3] block mb-1">Deuda en Crédito Base (S/)</label>
                <Input type="number" step="0.01" min="0" required value={baseCreditInput} onChange={(e) => setBaseCreditInput(e.target.value)} className="h-9 bg-black/50 border-white/10 text-xs" />
              </div>
              <Button type="submit" disabled={isPending} variant="secondary" className="h-9 text-xs">
                {isPending ? "Guardando..." : "Actualizar montos base"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      {/* Reclasificar retiros + Gastos de la tienda */}
      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="bg-white/[0.035] backdrop-blur-2xl">
          <CardHeader className="pb-2">
            <CardTitle className="text-[13px] font-medium text-[#A3A3A3]">
              Retiros &ldquo;Uso personal&rdquo; en la app ({withdrawals.length})
            </CardTitle>
            <p className="text-[11px] text-[#737373]">
              Si algún pago de la tienda (ej. internet S/ 27.97) quedó como retiro, pásalo a Gastos de la Tienda sin alterar la Caja.
            </p>
          </CardHeader>
          <CardContent className="space-y-2 max-h-80 overflow-y-auto">
            {withdrawals.length === 0 ? (
              <p className="text-xs text-[#737373] py-4">No hay retiros personales registrados.</p>
            ) : (
              withdrawals.map((w) => (
                <div key={w.id} className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-white truncate">{w.description || w.category}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/[0.06] text-[#A3A3A3]">
                        {w.isHistorical ? "Histórico" : "Nuevo"}
                      </span>
                    </div>
                    <span className="text-[11px] text-[#737373]">{fmtDateShort(w.date)} · {w.method} · {w.category}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-semibold text-amber-400 tabular-nums">{fmtMoney(w.amount)}</span>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isPending}
                      onClick={() => handleReclassify(w.id)}
                      className="h-7 px-2 text-[11px]"
                    >
                      Pasar a Tienda
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="bg-white/[0.035] backdrop-blur-2xl">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-[13px] font-medium text-[#A3A3A3] flex items-center gap-2">
                <Store className="w-4 h-4 text-[#0A84FF]" /> Gastos de la Tienda registrados
              </CardTitle>
              <p className="text-[11px] text-[#737373]">Luz, internet, servicios y compras del negocio</p>
            </div>
            <span className="text-sm font-semibold text-white tabular-nums">{fmtMoney(totalStoreExpensesAll)}</span>
          </CardHeader>
          <CardContent className="space-y-2 max-h-80 overflow-y-auto">
            {storeExpenses.length === 0 ? (
              <p className="text-xs text-[#737373] py-4">No hay gastos de tienda registrados aún.</p>
            ) : (
              storeExpenses.slice(0, 30).map((e) => (
                <div key={e.id} className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <span className="font-medium text-white block truncate">{e.description || e.category}</span>
                    <span className="text-[11px] text-[#737373]">{fmtDateShort(e.date)} · {e.method} · {e.category}</span>
                  </div>
                  <span className="font-semibold text-white tabular-nums shrink-0">{fmtMoney(e.amount)}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Historial de Mi Billetera */}
      <Card className="bg-white/[0.035] backdrop-blur-2xl">
        <CardHeader className="pb-2">
          <CardTitle className="text-[13px] font-medium text-[#A3A3A3] flex items-center gap-2">
            <History className="w-4 h-4" /> Registro de movimientos en Mi Billetera ({entries.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 max-h-72 overflow-y-auto">
          {entries.length === 0 ? (
            <p className="text-xs text-[#737373] py-3">Aún no hay movimientos registrados desde Mi Billetera.</p>
          ) : (
            entries.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-xs">
                <div className="min-w-0">
                  <span className="font-medium text-white block truncate">{item.note}</span>
                  <span className="text-[11px] text-[#737373]">
                    {fmtDateShort(item.date)} · {item.type} · {item.method || "N/A"} · {item.createdBy}
                  </span>
                </div>
                <span className="font-semibold text-[#E5E5E5] tabular-nums shrink-0">{fmtMoney(item.amount)}</span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  )
}
