"use client"

import { cn } from "@/lib/utils"

type Props = {
  name: string
  avatarUrl?: string | null
  className?: string
  textClassName?: string
}

export function UserAvatar({ name, avatarUrl, className, textClassName }: Props) {
  const initial = (name || "?").trim().charAt(0).toUpperCase() || "?"
  if (avatarUrl) {
    return <img src={avatarUrl} alt={name} className={cn("rounded-full object-cover border border-white/[0.12]", className)} />
  }
  return (
    <div className={cn("rounded-full bg-[#18181D] border border-white/[0.12] flex items-center justify-center text-[#F5F5F7] font-medium", className, textClassName)}>
      {initial}
    </div>
  )
}
