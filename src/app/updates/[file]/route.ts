import { NextResponse } from "next/server"
import fs from "node:fs"
import path from "node:path"
import { Readable } from "node:stream"

export const dynamic = "force-dynamic"

const UPDATES_DIR = process.env.UPDATES_DIR || "/data/updates"
const ALLOWED_EXT = /\.(yml|yaml|exe|blockmap)$/i

export async function GET(
  _req: Request,
  context: { params: { file: string } }
) {
  const raw = context.params?.file || ""
  const name = path.basename(raw)
  if (!name || name !== raw || !/^[A-Za-z0-9._-]+$/.test(name) || !ALLOWED_EXT.test(name)) {
    return NextResponse.json({ error: "Archivo no válido" }, { status: 400 })
  }

  const fullPath = path.join(UPDATES_DIR, name)
  if (!fs.existsSync(fullPath)) {
    return NextResponse.json({ error: "No encontrado" }, { status: 404 })
  }

  const stat = fs.statSync(fullPath)
  const contentType = name.endsWith(".yml") || name.endsWith(".yaml")
    ? "text/yaml; charset=utf-8"
    : "application/octet-stream"

  const nodeStream = fs.createReadStream(fullPath)
  const webStream = Readable.toWeb(nodeStream) as ReadableStream

  return new NextResponse(webStream, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(stat.size),
      "Cache-Control": name.endsWith(".yml") ? "no-store" : "public, max-age=3600",
    },
  })
}
