// src/components/sync-provider.tsx
"use client"

import { useEffect, useRef } from "react"

export function SyncProvider() {
  const syncing = useRef(false)
  const lastSync = useRef(0)

  useEffect(() => {
    const SYNC_INTERVAL = 60_000 // 1 minuto

    async function trySync() {
      if (syncing.current) return
      if (typeof navigator !== "undefined" && !navigator.onLine) return
      const now = Date.now()
      if (now - lastSync.current < SYNC_INTERVAL) return

      syncing.current = true
      try {
        const res = await fetch("/api/sync/trigger", { method: "POST", cache: "no-store" })
        if (res.ok) {
          lastSync.current = Date.now()
        }
      } catch (e) {
        console.warn("[sync] error:", e)
      } finally {
        syncing.current = false
      }
    }

    // Sync on mount
    trySync()
    // Sync periodically
    const interval = setInterval(trySync, SYNC_INTERVAL)
    // Sync when coming back online
    window.addEventListener("online", trySync)

    return () => {
      clearInterval(interval)
      window.removeEventListener("online", trySync)
    }
  }, [])

  return null
}
