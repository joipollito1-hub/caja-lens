import bcrypt from "bcryptjs"
import jwt, { JwtPayload } from "jsonwebtoken"
import { cookies } from "next/headers"
import { db } from "./db"

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET
  if (secret && secret.length >= 16) return secret
  if (
    process.env.NODE_ENV === "production" &&
    process.env.NEXT_PHASE !== "phase-production-build"
  ) {
    throw new Error("JWT_SECRET debe estar configurado en producción (mínimo 16 caracteres)")
  }
  return secret || "caja-lens-dev-secret-local-only"
}

export type SessionUser = {
  id: string
  name: string
  email: string
  role: "ADMIN" | "OPERATOR"
  avatarUrl?: string | null
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10)
}

export async function comparePassword(
  plain: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(plain, hash)
}

export function signSession(user: SessionUser): string {
  return jwt.sign(
    { id: user.id, name: user.name, email: user.email, role: user.role },
    getJwtSecret(),
    { algorithm: "HS256", expiresIn: "30d" }
  )
}

export function verifySession(token: string): SessionUser | null {
  try {
    const payload = jwt.verify(token, getJwtSecret(), {
      algorithms: ["HS256"],
    }) as JwtPayload & SessionUser
    if (!payload?.id || !payload?.email || !payload?.role) return null
    return {
      id: payload.id,
      name: payload.name || "",
      email: payload.email,
      role: payload.role as "ADMIN" | "OPERATOR",
    }
  } catch {
    return null
  }
}

export async function getSession(): Promise<SessionUser | null> {
  const store = await cookies()
  const token = store.get("caja_session")?.value
  if (!token) return null
  const payload = verifySession(token)
  if (!payload) return null
  const user = await db.user.findUnique({ where: { id: payload.id }, select: { id: true, name: true, email: true, role: true, avatarUrl: true, active: true } })
  if (!user || !user.active) return null
  return { id: user.id, name: user.name, email: user.email, role: user.role as "ADMIN" | "OPERATOR", avatarUrl: user.avatarUrl }
}

export async function requireAuth(): Promise<SessionUser> {
  const session = await getSession()
  if (!session) {
    const err: any = new Error("No autenticado")
    err.status = 401
    throw err
  }
  return session
}

export async function requireAdmin(): Promise<SessionUser> {
  const session = await requireAuth()
  if (session.role !== "ADMIN") {
    const err: any = new Error("Acceso denegado: se requiere rol administrador")
    err.status = 403
    throw err
  }
  return session
}

export async function findUserByEmail(email: string) {
  return db.user.findUnique({ where: { email } })
}

export async function auditLog({
  userId,
  action,
  entity,
  entityId,
  previousData,
  newData,
  tx,
}: {
  userId: string
  action: string
  entity: string
  entityId?: string
  previousData?: unknown
  newData?: unknown
  tx?: any
}) {
  const client = tx ?? db
  return client.auditLog.create({
    data: {
      userId,
      action,
      entity,
      entityId: entityId || null,
      previousData: previousData ? JSON.stringify(previousData) : null,
      newData: newData ? JSON.stringify(newData) : null,
    },
  })
}
