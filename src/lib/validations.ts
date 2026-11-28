import { z } from "zod"

const dateField = z.preprocess((v) => {
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v + "T12:00:00Z"
  return v
}, z.coerce.date())

const finiteNumber = (label: string) =>
  z.number({ invalid_type_error: `${label} inválido` }).finite(`${label} inválido`)

export const movementSchema = z.object({
  date: dateField,
  type: z.enum([
    "INCOME",
    "EXPENSE",
    "WITHDRAWAL",
    "TRANSFER",
    "ADJUSTMENT",
    "OPENING",
    "CLOSING",
  ]),
  accountId: z.string().min(1, "Cuenta requerida"),
  method: z.enum(["CASH", "YAPE", "OTHER"]),
  category: z.string().min(1, "Categoría requerida"),
  amount: finiteNumber("Monto").positive("El monto debe ser mayor a 0"),
  description: z.string().optional(),
  reference: z.string().optional(),
})

export const transferSchema = z.object({
  date: dateField,
  fromAccountId: z.string().min(1, "Cuenta origen requerida"),
  toAccountId: z.string().min(1, "Cuenta destino requerida"),
  amount: finiteNumber("Monto").positive("El monto debe ser mayor a 0"),
  reason: z.string().optional(),
})

export const saleSchema = z.object({
  date: dateField,
  totalSales: finiteNumber("Total ventas").nonnegative("Total inválido"),
  cashSales: finiteNumber("Ventas efectivo").nonnegative("Monto inválido").default(0),
  yapeSales: finiteNumber("Ventas Yape").nonnegative("Monto inválido").default(0),
  otherSales: finiteNumber("Ventas otros").nonnegative("Monto inválido").default(0),
  creditSales: finiteNumber("Ventas fiado").nonnegative("Monto inválido").default(0),
  notes: z.string().optional(),
})

export const openShiftSchema = z.object({
  date: dateField,
  openingCashBalance: finiteNumber("Saldo efectivo inicial").nonnegative("Saldo inicial inválido"),
  openingYapeBalance: finiteNumber("Saldo Yape inicial").nonnegative("Saldo inicial inválido"),
  openingReceivableBalance: finiteNumber("Saldo por cobrar inicial").nonnegative("Saldo inicial inválido"),
  notes: z.string().optional(),
})

export const closeShiftSchema = z.object({
  date: dateField,
  realCashBalance: finiteNumber("Saldo real efectivo"),
  realYapeBalance: finiteNumber("Saldo real Yape"),
  realReceivableBalance: finiteNumber("Saldo real por cobrar").nonnegative("Saldo por cobrar inválido"),
  notes: z.string().optional(),
})

export const creditSaleSchema = z.object({
  date: dateField,
  amount: finiteNumber("Monto").positive("Monto inválido"),
  description: z.string().optional(),
})

export const creditCollectionSchema = z.object({
  date: dateField,
  amount: finiteNumber("Monto").positive("Monto inválido"),
  accountId: z.string().min(1, "Cuenta requerida"),
  description: z.string().optional(),
})

export const voidMovementSchema = z.object({
  id: z.string().min(1, "ID requerido"),
  motive: z.string().trim().min(1, "El motivo de anulación es obligatorio."),
})

export const updateProfileSchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio."),
  bio: z.string().trim().optional().default(""),
  avatarUrl: z.string().trim().optional().default(""),
  bannerUrl: z.string().trim().optional().default(""),
})

export const configSchema = z.object({
  business_name: z.string().optional(),
  currency_symbol: z.string().optional(),
  timezone: z.string().optional(),
  min_cash_limit: z.string().optional(),
})

export type MovementInput = z.infer<typeof movementSchema>
export type TransferInput = z.infer<typeof transferSchema>
export type SaleInput = z.infer<typeof saleSchema>
export type OpenShiftInput = z.infer<typeof openShiftSchema>
export type CloseShiftInput = z.infer<typeof closeShiftSchema>
