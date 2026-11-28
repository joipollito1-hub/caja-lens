import { PrismaClient } from "@prisma/client"
import bcrypt from "bcryptjs"

const db = new PrismaClient()

async function main() {
  const salt = await bcrypt.genSalt(10)

  const adminEmail = process.env.ADMIN_EMAIL || "admin@cajalens.local"
  const adminName = process.env.ADMIN_NAME || "Administrador"
  const adminPassword = process.env.ADMIN_PASSWORD || "Admin123456!"
  const adminHash = await bcrypt.hash(adminPassword, salt)

  const opEmail = process.env.OPERATOR_EMAIL || "operador@cajalens.local"
  const opName = process.env.OPERATOR_NAME || "Operador"
  const opPassword = process.env.OPERATOR_PASSWORD || "Operador123456!"
  const opHash = await bcrypt.hash(opPassword, salt)

  const admin = await db.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: { name: adminName, email: adminEmail, passwordHash: adminHash, role: "ADMIN" },
  })

  await db.user.upsert({
    where: { email: opEmail },
    update: {},
    create: { name: opName, email: opEmail, passwordHash: opHash, role: "OPERATOR" },
  })

  await db.account.upsert({
    where: { id: "cash" },
    update: {},
    create: { id: "cash", name: "Efectivo", type: "CASH", active: true },
  })

  await db.account.upsert({
    where: { id: "yape" },
    update: {},
    create: { id: "yape", name: "Yape", type: "YAPE", active: true },
  })

  await db.config.upsert({
    where: { key: "business_name" },
    update: {},
    create: { key: "business_name", value: "Mi Tienda" },
  })
  await db.config.upsert({
    where: { key: "currency" },
    update: {},
    create: { key: "currency", value: "PEN" },
  })
  await db.config.upsert({
    where: { key: "currency_symbol" },
    update: {},
    create: { key: "currency_symbol", value: "S/" },
  })
  await db.config.upsert({
    where: { key: "timezone" },
    update: {},
    create: { key: "timezone", value: "America/Lima" },
  })
  await db.config.upsert({
    where: { key: "min_cash_limit" },
    update: {},
    create: { key: "min_cash_limit", value: "0" },
  })

  console.log("Seed completo")
  console.log("Admin:", adminEmail, "/", adminPassword)
  console.log("Operador:", opEmail, "/", opPassword)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await db.$disconnect()
  })
