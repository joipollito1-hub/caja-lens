"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Eye, EyeOff } from "lucide-react"
import Image from "next/image"

export default function WebLogin() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPw, setShowPw] = useState(false)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const router = useRouter()

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError("")
    try {
      const formData = new FormData()
      formData.append("email", email)
      formData.append("password", password)
      const res = await fetch("/api/auth/login", { method: "POST", body: formData })
      if (res.ok) {
        router.push("/web")
        router.refresh()
      } else {
        const data = await res.json().catch(() => ({}))
        setError(data.error || "Credenciales incorrectas")
      }
    } catch {
      setError("Error de conexión")
    }
    setLoading(false)
  }

  return (
    <div className="min-h-screen bg-[#050505] text-[#F5F5F7] flex items-center justify-center p-4 relative overflow-hidden">
      {/* subtle grid */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.02]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.9) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.9) 1px, transparent 1px)",
          backgroundSize: "32px 32px",
        }}
      />

      <div className="relative w-full max-w-[380px] rounded-[26px] bg-[#0B0B0D]/88 backdrop-blur-2xl border border-white/10 p-8 shadow-2xl">
        <div className="flex flex-col items-center text-center mb-7">
          <div className="h-12 w-12 rounded-2xl overflow-hidden border border-white/10 bg-[#111115] mb-4 flex items-center justify-center">
            <Image src="/logo.jpg" alt="Caja Lens" width={48} height={48} className="h-full w-full object-cover" priority />
          </div>
          <p className="text-[10px] font-medium tracking-[0.22em] uppercase text-[#5A5A63] mb-2">Estadísticas de venta</p>
          <h1 className="text-[22px] font-semibold tracking-tight text-[#F5F5F7]">Iniciar sesión</h1>
          <p className="text-[13px] text-[#9A9AA3] mt-1">Accede al panel ejecutivo de tu tienda.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2.5 text-[13px] text-red-300">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="email" className="text-[12px] font-medium text-[#9A9AA3]">Correo</label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              className="h-11 w-full rounded-xl bg-[#121216] border border-white/[0.08] px-3.5 text-[14px] text-[#F5F5F7] outline-none transition placeholder:text-[#5A5A63] focus:border-[#FF00B8]/70 focus:ring-1 focus:ring-[#FF00B8]/30"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="password" className="text-[12px] font-medium text-[#9A9AA3]">Contraseña</label>
            <div className="relative">
              <input
                id="password"
                type={showPw ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
                className="h-11 w-full rounded-xl bg-[#121216] border border-white/[0.08] px-3.5 pr-11 text-[14px] text-[#F5F5F7] outline-none transition placeholder:text-[#5A5A63] focus:border-[#FF00B8]/70 focus:ring-1 focus:ring-[#FF00B8]/30"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 h-7 w-7 rounded-lg flex items-center justify-center text-[#5A5A63] hover:text-[#9A9AA3] hover:bg-white/[0.04] transition"
                aria-label={showPw ? "Ocultar contraseña" : "Mostrar contraseña"}
                tabIndex={-1}
              >
                {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-2 h-11 w-full rounded-xl bg-[#FF00B8] text-[14px] font-semibold text-white transition hover:brightness-110 active:brightness-95 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {loading ? (
              <span className="inline-flex items-center gap-2">
                <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                Ingresando…
              </span>
            ) : "Ingresar"}
          </button>
        </form>
      </div>
    </div>
  )
}