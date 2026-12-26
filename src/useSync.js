import { useCallback, useEffect, useRef, useState } from 'react'
import * as store from './lib/store.js'
import { supabase } from './lib/supabase.js'
import { syncOnce } from './lib/sync.js'

// Syncs on login, shortly after every change, and whenever the app comes back into view.
export function useSync() {
  const [user, setUser] = useState(null)
  const [state, setState] = useState('idle') // idle | busy | ok | error
  const [recovery, setRecovery] = useState(false)
  const running = useRef(null)
  const id = user?.id

  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      setUser((old) => (old?.id === session?.user?.id ? old : session?.user ?? null))
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const sync = useCallback(async () => {
    if (!id) return false
    // One at a time; a call during a sync runs a fresh one after it, so the last edit is never missed.
    while (running.current) await running.current
    setState('busy')
    running.current = syncOnce(supabase, id, store).then(() => true, (err) => {
      console.warn('Sync failed:', err)
      return false
    })
    const ok = await running.current
    running.current = null
    setState(ok ? 'ok' : 'error')
    return ok
  }, [id])

  useEffect(() => {
    if (!id) return
    let timer = setTimeout(sync, 0)
    const soon = () => { clearTimeout(timer); timer = setTimeout(sync, 1500) }
    const seen = () => {
      if (document.visibilityState === 'visible') soon()
      else { clearTimeout(timer); sync() } // leaving the app: send the last change now
    }
    const off = store.onEdit(soon)
    document.addEventListener('visibilitychange', seen)
    window.addEventListener('online', soon)
    return () => {
      clearTimeout(timer)
      off()
      document.removeEventListener('visibilitychange', seen)
      window.removeEventListener('online', soon)
    }
  }, [id, sync])

  // The library leaves this device on log out, so everything has to be in the cloud first.
  const signOut = async () => {
    if (!(await sync())) return false
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    if (error) return false
    store.clearLibrary()
    store.setOwner(null)
    return true
  }
  return { user, state, sync, signOut, recovery, endRecovery: () => setRecovery(false) }
}
