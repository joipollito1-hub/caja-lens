"use client"

import { useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Camera, Trash2 } from "lucide-react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { UserAvatar } from "@/components/user-avatar"
import type { SessionUser } from "@/lib/auth"

async function resizeImage(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image()
    i.onload = () => resolve(i)
    i.onerror = reject
    i.src = dataUrl
  })
  const size = 256
  const canvas = document.createElement("canvas")
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("No canvas")
  const scale = Math.max(size / img.width, size / img.height)
  const w = img.width * scale
  const h = img.height * scale
  const x = (size - w) / 2
  const y = (size - h) / 2
  ctx.fillStyle = "#18181D"
  ctx.fillRect(0, 0, size, size)
  ctx.drawImage(img, x, y, w, h)
  return canvas.toDataURL("image/webp", 0.85)
}

export function ProfileDialog({ open, onOpenChange, user }: { open: boolean; onOpenChange: (v: boolean) => void; user: SessionUser }) {
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  async function saveAvatar(avatarUrl: string | null) {
    setError(null)
    startTransition(async () => {
      try {
        const res = await fetch("/api/profile/avatar", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ avatarUrl }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || "No se pudo actualizar la foto")
        router.refresh()
      } catch (e: any) {
        setError(e.message || "Error al actualizar")
      }
    })
  }

  async function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { setError("Usa PNG, JPG o WebP."); return }
    try {
      const resized = await resizeImage(file)
      await saveAvatar(resized)
    } catch {
      setError("No se pudo procesar la imagen")
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[380px] rounded-2xl border border-white/10 bg-[#0E0E12]/95 backdrop-blur-xl p-6">
        <DialogHeader>
          <DialogTitle className="text-[15px] font-medium text-[#F5F5F7]">Mi perfil</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col items-center pt-2 pb-1">
          <UserAvatar name={user.name} avatarUrl={user.avatarUrl} className="w-[88px] h-[88px] text-2xl" />
          <p className="mt-4 text-[14px] font-medium text-[#F5F5F7]">{user.name}</p>
          <p className="text-[12px] text-[#A1A1AA] mt-0.5">{user.role === "ADMIN" ? "Administrador" : "Operador"}</p>
        </div>

        {error && <div className="rounded-lg border border-[#EF4444]/20 bg-[#EF4444]/10 px-3 py-2 text-[12px] text-[#FCA5A5]">{error}</div>}

        <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={onFileChange} />

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            disabled={pending}
            onClick={() => inputRef.current?.click()}
            className="flex-1 h-10 rounded-xl bg-[#FF00B8] text-white text-[13px] font-medium hover:brightness-110 transition disabled:opacity-50 inline-flex items-center justify-center gap-2"
          >
            <Camera className="h-4 w-4" /> Subir imagen
          </button>
          {user.avatarUrl && (
            <button
              type="button"
              disabled={pending}
              onClick={() => saveAvatar(null)}
              className="h-10 px-4 rounded-xl border border-white/[0.08] text-[#A1A1AA] text-[13px] hover:text-[#F5F5F7] hover:bg-white/[0.04] transition disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              <Trash2 className="h-4 w-4" /> Quitar
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
