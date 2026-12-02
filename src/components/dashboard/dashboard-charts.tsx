"use client"

import { ResponsiveContainer, AreaChart, Area, PieChart, Pie, Cell, Tooltip, XAxis, YAxis, CartesianGrid, Legend } from "recharts"
import { money } from "@/lib/format"

const COLORS = ["#0A84FF", "#30D158", "#8B5CF6", "#FF9F0A", "#14B8A6", "#FF453A"]

export function FlowChart({ data }: { data: { date: string; income: number; expense: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={data}>
        <defs>
          <linearGradient id="flowIncome" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#0A84FF" stopOpacity={0.35} />
            <stop offset="95%" stopColor="#0A84FF" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="flowExpense" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#FF453A" stopOpacity={0.25} />
            <stop offset="95%" stopColor="#FF453A" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
        <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#71717A" }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fontSize: 11, fill: "#71717A" }} axisLine={false} tickLine={false} />
        <Tooltip
          formatter={(v: number) => money(v)}
          contentStyle={{ backgroundColor: "rgba(18,18,22,0.92)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: "12px", color: "#F5F5F7", backdropFilter: "blur(12px)" }}
        />
        <Legend />
        <Area type="monotone" dataKey="income" stroke="#0A84FF" strokeWidth={2.5} fill="url(#flowIncome)" dot={false} name="Ingresos" />
        <Area type="monotone" dataKey="expense" stroke="#FF453A" strokeWidth={2} fill="url(#flowExpense)" dot={false} name="Gastos" />
      </AreaChart>
    </ResponsiveContainer>
  )
}

export function Donut({ data }: { data: { name: string; value: number }[] }) {
  const safe = data.length ? data : [{ name: "Sin datos", value: 1 }]
  return (
    <ResponsiveContainer width="100%" height={220}>
      <PieChart>
        <Tooltip formatter={(v: number) => money(v)} contentStyle={{ backgroundColor: "rgba(18,18,22,0.92)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: "12px", color: "#F5F5F7" }} />
        <Pie data={safe} cx="50%" cy="50%" innerRadius={56} outerRadius={80} paddingAngle={4} dataKey="value" stroke="none">
          {safe.map((_, i) => <Cell key={i} fill={data.length ? COLORS[i % COLORS.length] : "#27272A"} />)}
        </Pie>
      </PieChart>
    </ResponsiveContainer>
  )
}
