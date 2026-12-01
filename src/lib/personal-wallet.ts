import { db } from "@/lib/db"

export const PERSONAL_WALLET_CONFIG_KEY = "personal_wallet_v1"

export type PersonalWalletEntryType =
  | "PAY_CASH_DEBT"        // Abono a Caja (sube Caja, baja Deuda Principal)
  | "TAKE_FROM_CAJA"       // Retiro personal desde Billetera (baja Caja, sube Deuda Principal)
  | "EXTERNAL_CASH_ADD"    // Deuda/gasto personal externo (sin tocar Caja, sube Deuda Principal)
  | "EXTERNAL_CASH_PAY"    // Pago/ajuste externo a Deuda Principal (sin tocar Caja, baja Deuda Principal)
  | "CREDIT_PAY"           // Abono a Deuda en Crédito (baja Crédito; opcionalmente sube Caja)
  | "CREDIT_ADD"           // Ajuste/aumento a Deuda en Crédito (sin tocar Deuda Principal)
  | "RECLASSIFY_TO_STORE"  // Reclasificación de Retiro -> Gasto de Tienda

export interface PersonalWalletEntry {
  id: string
  date: string // ISO
  type: PersonalWalletEntryType
  amount: number
  method?: "CASH" | "YAPE" | "EXTERNAL"
  note: string
  movementId?: string
  createdBy: string
}

export interface PersonalWalletState {
  baseCashDebt: number
  creditDebt: number
  cutoffIso: string
  entries: PersonalWalletEntry[]
}

const DEFAULT_WALLET_STATE = (): PersonalWalletState => ({
  baseCashDebt: 291,
  creditDebt: 352.5,
  cutoffIso: new Date().toISOString(),
  entries: [],
})

export async function getOrInitPersonalWallet(): Promise<PersonalWalletState> {
  const row = await db.config.findUnique({ where: { key: PERSONAL_WALLET_CONFIG_KEY } })
  if (row?.value) {
    try {
      const parsed = JSON.parse(row.value) as Partial<PersonalWalletState>
      return {
        baseCashDebt: Number.isFinite(Number(parsed.baseCashDebt)) ? Number(parsed.baseCashDebt) : 291,
        creditDebt: Number.isFinite(Number(parsed.creditDebt)) ? Number(parsed.creditDebt) : 352.5,
        cutoffIso: typeof parsed.cutoffIso === "string" && parsed.cutoffIso ? parsed.cutoffIso : new Date().toISOString(),
        entries: Array.isArray(parsed.entries) ? parsed.entries : [],
      }
    } catch {
      // fall through to default
    }
  }

  const initial = DEFAULT_WALLET_STATE()
  await db.config.upsert({
    where: { key: PERSONAL_WALLET_CONFIG_KEY },
    update: { value: JSON.stringify(initial) },
    create: { key: PERSONAL_WALLET_CONFIG_KEY, value: JSON.stringify(initial) },
  })
  return initial
}

export async function savePersonalWallet(state: PersonalWalletState, tx?: any): Promise<void> {
  const client = tx || db
  await client.config.upsert({
    where: { key: PERSONAL_WALLET_CONFIG_KEY },
    update: { value: JSON.stringify(state) },
    create: { key: PERSONAL_WALLET_CONFIG_KEY, value: JSON.stringify(state) },
  })
}

export function computePersonalWalletSummary(
  state: PersonalWalletState,
  withdrawals: Array<{ id: string; amount: any; createdAt: Date; date: Date; category: string; description: string | null; method: string }>
) {
  const cutoffMs = new Date(state.cutoffIso).getTime()

  // Históricos (ya incluidos dentro de baseCashDebt = 291, NO se vuelven a sumar)
  const historicalWithdrawals = withdrawals.filter((w) => new Date(w.createdAt).getTime() <= cutoffMs)
  const historicalWithdrawalsTotal = historicalWithdrawals.reduce((s, w) => s + Number(w.amount), 0)

  // Nuevos retiros registrados después de activar la billetera (sí suman a la deuda actual)
  const newWithdrawals = withdrawals.filter((w) => new Date(w.createdAt).getTime() > cutoffMs)
  const newWithdrawalsTotal = newWithdrawals.reduce((s, w) => s + Number(w.amount), 0)

  const cashDebtPayments = state.entries
    .filter((e) => e.type === "PAY_CASH_DEBT" || e.type === "EXTERNAL_CASH_PAY")
    .reduce((s, e) => s + Number(e.amount), 0)

  const externalCashAdds = state.entries
    .filter((e) => e.type === "EXTERNAL_CASH_ADD")
    .reduce((s, e) => s + Number(e.amount), 0)

  const creditPays = state.entries
    .filter((e) => e.type === "CREDIT_PAY")
    .reduce((s, e) => s + Number(e.amount), 0)

  const creditAdds = state.entries
    .filter((e) => e.type === "CREDIT_ADD")
    .reduce((s, e) => s + Number(e.amount), 0)

  const priorDebtBeforeApp = Math.max(0, state.baseCashDebt - historicalWithdrawalsTotal)
  const currentCashDebt = Math.max(0, state.baseCashDebt + newWithdrawalsTotal + externalCashAdds - cashDebtPayments)
  const currentCreditDebt = Math.max(0, state.creditDebt + creditAdds - creditPays)

  return {
    baseCashDebt: state.baseCashDebt,
    historicalWithdrawalsTotal,
    priorDebtBeforeApp,
    newWithdrawalsTotal,
    cashDebtPayments,
    externalCashAdds,
    currentCashDebt,
    currentCreditDebt,
    combinedTotal: currentCashDebt + currentCreditDebt,
  }
}
