"use client"

import { useEffect } from "react"

export function SyncBeacon() {
  useEffect(() => {
    let alive = true
    const ping = async () => {
      if (!alive || typeof navigator !== "undefined" && !navigator.onLine) return
      try { await fetch("/api/sync/trigger", { method: "POST", cache: "no-store" }) } catch {}
    }
    ping()
    const t = setInterval(ping, 60000)
    const onOnline = () => ping()
    const onFocus = () => ping()
    window.addEventListener("online", onOnline)
    window.addEventListener("focus", onFocus)
    return () => { alive = false; clearInterval(t); window.removeEventListener("online", onOnline); window.removeEventListener("focus", onFocus) }
  }, [])
  return null
}