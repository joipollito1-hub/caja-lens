"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

export function Card({ className, children, ...props }: any) {
  return (
    <div
      className={cn(
        "rounded-xl border border-white/[0.07] bg-[#0C0C0C] text-[#F5F5F5]",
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
