"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

export function Table({ className, ...props }: any) {
  return (
    <div className="rounded-md border">
      <table className="w-full text-sm {className}" {...props} />
    </div>
  )
}

export function TableHeader({ className, ...props }: any) {
  return (
    <thead className={cn("[&_tr]:border-b", className)} {...props} />
  )
}

export function TableBody({ className, ...props }: any) {
  return <tbody className={cn("[&_tr:last-child]:border-0", className)} {...props} />
}

export function TableFooter({ className, ...props }: any) {
  return (
    <tfoot
      className={cn(
        "border-t bg-muted/50 font-medium",
        className
      )}
      {...props}
    />
  )
}

export function TableRow({ className, ...props }: any) {
  return (
    <tr className={cn("border-b transition-colors hover:bg-muted/50 data-[state=selected]:bg-muted", className)} {...props} />
  )
}

export function TableHead({ className, ...props }: any) {
  return (
    <th
      className={cn(
        "h-4 px-4 text-left align-middle font-medium text-muted-foreground",
        className
      )}
      {...props}
    />
  )
}

export function TableCell({ className, ...props }: any) {
  return (
    <td
      className={cn("p-4 align-middle", className)}
      {...props}
    />
  )
}

export function TableCaption({ className, ...props }: any) {
  return (
    <caption className={cn("mt-4 text-sm text-muted-foreground", className)} {...props} />
  )
}
