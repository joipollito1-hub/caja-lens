// src/components/sync-provider.tsx
"use client"

import { useEffect, useRef } from "react"
import { isSupabaseConfigured } from "@/lib/supabase"
import { syncToCloud, isOnline } from "@/lib/sync"

export function SyncProvider() {
  const syncing = useRef(false)
  const lastSync = useRef(0)

  useEffect(() => {
    if (!isSupabaseConfigured()) return

    const SYNC_INTERVAL = 60_000 // 1 minuto

    async function trySync() {
      if (syncing.current) return
      const now = Date.now()
      if (now - lastSync.current < SYNC_INTERVAL) return

      const online = await isOnline()
      if (!online) return

      syncing.current = true
      try {
        const result = await syncToCloud()
        if (result.ok) {
          lastSync.current = Date.now()
          console.log(`[sync] ${result.synced} registros sincronizados`)
        } else {
          console.warn("[sync] error:", result.error)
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
