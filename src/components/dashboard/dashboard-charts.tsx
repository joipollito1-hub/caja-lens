"use client"

import { ResponsiveContainer, LineChart, Line, PieChart, Pie, Cell, Tooltip, XAxis, YAxis, CartesianGrid, Legend } from "recharts"
import { money } from "@/lib/format"

const COLORS = ["#FF00B8", "#E100FF", "#7C3AED", "#10B981", "#F59E0B", "#EF4444"]

export function FlowChart({ data }: { data: { date: string; income: number; expense: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <LineChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
        <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#A3A3A3" }} />
        <YAxis tick={{ fontSize: 11, fill: "#A3A3A3" }} />
        <Tooltip formatter={(v: number) => money(v)} contentStyle={{ backgroundColor: "#0A0A0A", border: "1px solid rgba(255,255,255,0.1)", color: "#F5F5F5" }} />
        <Legend />
        <Line type="monotone" dataKey="income" stroke="#FF00B8" strokeWidth={2} dot={false} name="Ingresos" />
        <Line type="monotone" dataKey="expense" stroke="#EF4444" strokeWidth={2} dot={false} name="Gastos" />
      </LineChart>
    </ResponsiveContainer>
  )
}

export function Donut({ data }: { data: { name: string; value: number }[] }) {
  const safe = data.length ? data : [{ name: "Sin datos", value: 1 }]
  return (
    <ResponsiveContainer width="100%" height={220}>
      <PieChart>
        <Tooltip formatter={(v: number) => money(v)} contentStyle={{ backgroundColor: "#0A0A0A", border: "1px solid rgba(255,255,255,0.1)", color: "#F5F5F5" }} />
        <Pie data={safe} cx="50%" cy="50%" innerRadius={55} outerRadius={80} paddingAngle={4} dataKey="value">
          {safe.map((_, i) => <Cell key={i} fill={data.length ? COLORS[i % COLORS.length] : "#333"} />)}
        </Pie>
      </PieChart>
    </ResponsiveContainer>
  )
}
