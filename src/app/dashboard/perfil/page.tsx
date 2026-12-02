import { db } from "@/lib/db"
import { getSession } from "@/lib/auth"
import { redirect } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import ProfileForm from "./profile-form"

export const dynamic = "force-dynamic"

export default async function PerfilPage() {
  const session = await getSession()
  if (!session) redirect("/login")
  const user = await db.user.findUnique({ where: { id: session.id } })
  if (!user) redirect("/login")

  const initials = user.name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()
  const safeBannerUrl =
    user.bannerUrl &&
    (/^https?:\/\/[^\s"'()]+$/i.test(user.bannerUrl) ||
      /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(user.bannerUrl))
      ? user.bannerUrl
      : null

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold text-[#F5F5F5]">Mi perfil</h1>
        <p className="text-[#A3A3A3] text-sm">Tu identidad dentro de Caja Lens.</p>
      </div>

      {/* Discord-style card */}
      <div className="rounded-2xl border border-white/10 bg-white/[0.035] backdrop-blur-2xl overflow-hidden shadow-xl">
        <div className="h-36 relative bg-[#111]" style={safeBannerUrl ? { backgroundImage: `url("${safeBannerUrl}")`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}>
          {!safeBannerUrl && <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(255,0,184,0.35),transparent_50%),linear-gradient(135deg,#1a0a14,#0a0a0a_60%)]" />}
        </div>
        <div className="px-6 pb-6">
          <div className="-mt-12 mb-4 flex items-end justify-between gap-4">
            <div className="w-24 h-24 rounded-full border-4 border-[#0A0A0A] bg-[#111] overflow-hidden shadow-lg">
              {user.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={user.avatarUrl} alt={user.name} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-[#0A84FF]/20 text-[#0A84FF] text-2xl font-black">{initials}</div>
              )}
            </div>
            <span className={`mb-2 inline-flex rounded-full px-3 py-1 text-xs font-medium border ${user.role === "ADMIN" ? "border-[#0A84FF]/40 text-[#0A84FF] bg-[#0A84FF]/10" : "border-white/10 text-[#A3A3A3] bg-white/5"}`}>
              {user.role === "ADMIN" ? "Administrador" : "Operador"}
            </span>
          </div>
          <h2 className="text-2xl font-bold text-[#F5F5F5]">{user.name}</h2>
          <p className="text-sm text-[#A3A3A3]">{user.email}</p>
          <div className="mt-4 rounded-lg bg-black/20 border border-white/5 p-4">
            <p className="text-xs uppercase tracking-wider text-[#A3A3A3] mb-1">Bio</p>
            <p className="text-sm text-[#F5F5F5] whitespace-pre-wrap">{user.bio || "Sin bio todavía."}</p>
          </div>
        </div>
      </div>

      <Card className="border-white/10 bg-white/[0.035] backdrop-blur-2xl">
        <CardHeader><CardTitle className="text-base text-[#F5F5F5]">Editar perfil</CardTitle></CardHeader>
        <CardContent>
          <ProfileForm user={{ name: user.name, bio: user.bio, avatarUrl: user.avatarUrl, bannerUrl: user.bannerUrl }} />
        </CardContent>
      </Card>
    </div>
  )
}
