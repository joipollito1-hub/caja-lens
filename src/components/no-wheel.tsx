"use client"

import { useEffect } from "react"

export function NoWheel() {
  useEffect(() => {
    const handler = (e: WheelEvent) => {
      const target = e.target as HTMLElement | null
      if (target?.tagName === "INPUT" && (target as HTMLInputElement).type === "number") {
        e.preventDefault()
        ;(target as HTMLInputElement).blur()
      }
    }
    document.addEventListener("wheel", handler, { passive: false })
    return () => document.removeEventListener("wheel", handler)
  }, [])
  return null
}
