export function toCsv(rows: Record<string, unknown>[], headers?: string[]): string {
  if (rows.length === 0) return ""
  const cols = headers ?? Object.keys(rows[0])
  const escape = (v: unknown) => {
    let s = v === null || v === undefined ? "" : String(v)
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s
    if (/[",\n;]/.test(s)) return `"${s.replace(/"/g, '""')}"`
    return s
  }
  const lines = [cols.join(";"), ...rows.map((r) => cols.map((c) => escape(r[c])).join(";"))]
  return "\uFEFF" + lines.join("\n") // BOM for Excel
}
