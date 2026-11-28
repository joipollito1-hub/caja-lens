"use client"

import { useEffect } from "react"
import { useFormState, useFormStatus } from "react-dom"
import { X } from "lucide-react"
import { loginAction } from "./action"
import { LOGO_DATA_URI } from "@/lib/logo"

function Submit() {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      disabled={pending}
      className="app-no-drag w-full h-11 rounded-xl bg-[#FF00B8] text-white text-[13px] font-medium tracking-[0.01em] hover:brightness-110 active:brightness-95 transition disabled:opacity-50"
    >
      {pending ? "Verificando..." : "Continuar"}
    </button>
  )
}

export default function LoginPage() {
  const [state, formAction] = useFormState(loginAction, null)

  useEffect(() => {
    const html = document.documentElement
    const body = document.body
    const prevHtmlBg = html.style.background
    const prevBodyBg = body.style.background
    const prevBodyOverflow = body.style.overflow
    html.style.background = "transparent"
    body.style.background = "transparent"
    body.style.overflow = "hidden"
    return () => {
      html.style.background = prevHtmlBg
      body.style.background = prevBodyBg
      body.style.overflow = prevBodyOverflow
    }
  }, [])

  return (
    <div className="h-screen w-screen bg-transparent p-0 overflow-hidden">
      <main className="relative h-full w-full rounded-[28px] border border-white/15 bg-[rgba(8,8,10,0.82)] backdrop-blur-xl overflow-hidden">
        <div className="app-drag absolute top-0 left-0 right-0 h-12" />
        <button
          type="button"
          aria-label="Cerrar"
          onClick={() => (window as any).cajaLens?.close?.()}
          className="app-no-drag absolute top-4 right-4 w-7 h-7 rounded-md flex items-center justify-center text-[#71717A] hover:text-[#F5F5F7] hover:bg-white/[0.06] transition-colors z-10"
        >
          <X className="h-4 w-4" strokeWidth={1.8} />
        </button>

        <div className="h-full flex flex-col justify-center px-8">
          <div className="mb-8">
            <img src={LOGO_DATA_URI} alt="Logo" className="w-11 h-11 rounded-[12px] object-cover mb-7 app-no-drag" />
            <p className="text-[11px] font-medium tracking-[0.18em] uppercase text-[#52525B] mb-3">Control de caja</p>
            <h1 className="text-[28px] leading-[1.1] font-semibold tracking-[-0.03em] text-[#F5F5F7]">Iniciar sesión</h1>
            <p className="text-[13px] text-[#71717A] mt-2">Ingresa con tu cuenta para continuar.</p>
          </div>

          {state?.error && (
            <div className="mb-5 rounded-[10px] border border-[#EF4444]/20 bg-[#EF4444]/[0.08] px-3.5 py-3 text-[13px] text-[#FCA5A5]">
              {state.error}
            </div>
          )}

          <form action={formAction} className="space-y-4 app-no-drag">
            <div className="space-y-2">
              <label htmlFor="email" className="block text-[12px] font-medium text-[#A1A1AA]">Correo electrónico</label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                required
                className="w-full h-11 rounded-xl border border-white/[0.08] bg-[#0F0F12]/80 px-3.5 text-[13px] text-[#F5F5F7] outline-none transition focus:border-[#FF00B8]/70 focus:bg-[#17171B]"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="password" className="block text-[12px] font-medium text-[#A1A1AA]">Contraseña</label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                className="w-full h-11 rounded-xl border border-white/[0.08] bg-[#0F0F12]/80 px-3.5 text-[13px] text-[#F5F5F7] outline-none transition focus:border-[#FF00B8]/70 focus:bg-[#17171B]"
              />
            </div>

            <div className="pt-2">
              <Submit />
            </div>
          </form>
        </div>
      </main>
    </div>
  )
}
