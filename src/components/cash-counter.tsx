"use client"

import { useState } from "react"
import { Calculator, RotateCcw, ArrowRight } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { money } from "@/lib/format"

const BILLS = [
  { key: "b100", label: "Billetes S/ 100", value: 100 },
  { key: "b50", label: "Billetes S/ 50", value: 50 },
  { key: "b20", label: "Billetes S/ 20", value: 20 },
  { key: "b10", label: "Billetes S/ 10", value: 10 },
] as const

const COINS = [
  { key: "c5", label: "Monedas S/ 5", value: 5 },
  { key: "c2", label: "Monedas S/ 2", value: 2 },
  { key: "c1", label: "Monedas S/ 1", value: 1 },
  { key: "c050", label: "Monedas S/ 0.50", value: 0.5 },
] as const

export function CashCounter({
  onApply,
  applyLabel = "Pasar a Efectivo total ahora",
}: {
  onApply: (total: number) => void
  applyLabel?: string
}) {
  const [counts, setCounts] = useState<Record<string, string>>({})
  const [sobras, setSobras] = useState<string>("")
  const [open, setOpen] = useState(false)

  const billTotal = BILLS.reduce((s, b) => s + (Number(counts[b.key] || 0) * b.value), 0)
  const coinTotal = COINS.reduce((s, c) => s + (Number(counts[c.key] || 0) * c.value), 0)
  const sobrasN = Math.max(0, Number(sobras || 0) || 0)
  const total = Number((billTotal + coinTotal + sobrasN).toFixed(2))

  function setQty(key: string, val: string) {
    const clean = val === "" ? "" : String(Math.max(0, Math.floor(Number(val) || 0)))
    setCounts((prev) => ({ ...prev, [key]: clean }))
  }

  function reset() {
    setCounts({})
    setSobras("")
  }

  return (
    <Card className="border-white/10 bg-white/[0.035] backdrop-blur-2xl">
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <div className="flex items-center gap-2">
          <Calculator className="h-4 w-4 text-[#0A84FF]" />
          <div>
            <CardTitle className="text-base text-[#F5F5F5]">Conteo rápido de efectivo</CardTitle>
            <p className="text-xs text-[#A3A3A3]">Calcula billetes, monedas y sobras sin guardar nada automáticamente.</p>
          </div>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => setOpen((v) => !v)}>
          {open ? "Ocultar" : "Abrir conteo"}
        </Button>
      </CardHeader>

      {open && (
        <CardContent className="space-y-4 pt-0">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {BILLS.map((b) => {
              const qty = Number(counts[b.key] || 0)
              return (
                <div key={b.key} className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-2.5">
                  <div className="flex items-center justify-between mb-1">
                    <Label className="text-xs text-[#E4E4E7]">{b.label}</Label>
                    <span className="text-[11px] text-[#71717A] tabular-nums">{money(qty * b.value)}</span>
                  </div>
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    placeholder="0"
                    value={counts[b.key] ?? ""}
                    onChange={(e) => setQty(b.key, e.target.value)}
                    className="h-9"
                  />
                </div>
              )
            })}
            {COINS.map((c) => {
              const qty = Number(counts[c.key] || 0)
              return (
                <div key={c.key} className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-2.5">
                  <div className="flex items-center justify-between mb-1">
                    <Label className="text-xs text-[#E4E4E7]">{c.label}</Label>
                    <span className="text-[11px] text-[#71717A] tabular-nums">{money(qty * c.value)}</span>
                  </div>
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    placeholder="0"
                    value={counts[c.key] ?? ""}
                    onChange={(e) => setQty(c.key, e.target.value)}
                    className="h-9"
                  />
                </div>
              )
            })}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 items-end">
            <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-2.5">
              <Label className="text-xs text-[#E4E4E7] block mb-1">Sobras / monedas pequeñas (S/ directo)</Label>
              <Input
                type="number"
                min="0"
                step="0.10"
                placeholder="Ej: 2.40"
                value={sobras}
                onChange={(e) => setSobras(e.target.value)}
                className="h-9"
              />
            </div>

            <div className="rounded-lg border border-[#0A84FF]/25 bg-[#0A84FF]/[0.06] p-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-[#A3A3A3]">Total contado</p>
                <p className="text-xl font-bold text-[#F5F5F5] tabular-nums">{money(total)}</p>
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={reset} title="Limpiar">
                  <RotateCcw className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="magenta"
                  size="sm"
                  disabled={total <= 0}
                  onClick={() => onApply(total)}
                >
                  {applyLabel} <ArrowRight className="h-3.5 w-3.5 ml-1" />
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      )}
    </Card>
  )
}
