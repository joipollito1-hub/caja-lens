// src/app/web/layout.tsx
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Caja Lens — Web",
  description: "Vista web de flujo de caja",
}

export default function WebLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#0A0A0A] text-[#F5F5F5]">
      {children}
    </div>
  )
}
