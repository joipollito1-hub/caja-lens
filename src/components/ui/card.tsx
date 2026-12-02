"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

export function Card({ className, children, ...props }: any) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-white/[0.09] bg-white/[0.035] backdrop-blur-2xl text-[#F5F5F7] shadow-[0_8px_32px_rgba(0,0,0,0.35),inset_0_1px_0_0_rgba(255,255,255,0.07)]",
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export function CardHeader({ className, ...props }: any) {
  return (
    <div className={cn("flex flex-col space-y-1.5 p-6", className)} {...props} />
  )
}

export function CardTitle({ className, ...props }: any) {
  return <h3 className={cn("text-2xl font-semibold leading-none tracking-tight", className)} {...props} />
}

export function CardDescription({ className, ...props }: any) {
  return <p className={cn("text-sm text-[#A3A3A3]", className)} {...props} />
}

export function CardContent({ className, ...props }: any) {
  return <div className={cn("p-6 pt-0", className)} {...props} />
}

export function CardFooter({ className, ...props }: any) {
  return <div className={cn("flex items-center p-6 pt-0", className)} {...props} />
}
