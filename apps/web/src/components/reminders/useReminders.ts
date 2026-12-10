import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '@/contexts/AuthProvider'
import {
  createReminder,
  deleteReminder,
  fetchReminders,
  reminderSortKey,
  updateReminder,
  type Reminder,
  type ReminderInput,
} from '@/lib/reminders-queries'

// how long a ticked reminder stays (struck through) before it leaves the list — time to undo
const DONE_LINGER_MS = 1500

/**
 * Own reminders, open ones only. skillNodeId → just that skill's (Learn page).
 * Ticking marks it done right away in the database; it lingers struck-through for a moment,
 * and ticking again in that window undoes it.
 */
export function useReminders(skillNodeId?: string) {
  const { session } = useAuth()
  const userId = session?.user.id
  const [items, setItems] = useState<Reminder[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>())

  useEffect(() => {
    if (!userId) return
    let alive = true
    fetchReminders(skillNodeId)
      .then(r => { if (alive) { setItems(r); setError(null) } })
      .catch(e => { if (alive) setError(e instanceof Error ? e.message : 'Could not load reminders.') })
    return () => { alive = false }
  }, [userId, skillNodeId])

  useEffect(() => {
    const t = timers.current
    return () => { t.forEach(clearTimeout) }
  }, [])

  const sorted = (items ?? []).slice().sort((a, b) => reminderSortKey(a).localeCompare(reminderSortKey(b)) || a.created_at.localeCompare(b.created_at))

  const add = useCallback(async (input: ReminderInput) => {
    if (!userId) return
    const r = await createReminder(userId, input)
    setItems(list => [...(list ?? []), r])
  }, [userId])

  const edit = useCallback(async (id: string, input: ReminderInput) => {
    await updateReminder(id, input)
    setItems(list => (list ?? []).map(r => (r.id === id ? { ...r, ...input } : r)))
  }, [])

  const toggleDone = useCallback((r: Reminder) => {
    const done = r.done_at ? null : new Date().toISOString()
    setItems(list => (list ?? []).map(x => (x.id === r.id ? { ...x, done_at: done } : x)))
    clearTimeout(timers.current.get(r.id))
    if (done) {
      timers.current.set(r.id, setTimeout(() => {
        setItems(list => (list ?? []).filter(x => x.id !== r.id || !x.done_at))
        timers.current.delete(r.id)
      }, DONE_LINGER_MS))
    }
    updateReminder(r.id, { done_at: done }).catch(e => {
      setError(e instanceof Error ? e.message : 'Could not save.')
      setItems(list => (list ?? []).map(x => (x.id === r.id ? { ...x, done_at: r.done_at } : x)))
    })
  }, [])

  const remove = useCallback(async (id: string) => {
    await deleteReminder(id)
    setItems(list => (list ?? []).filter(x => x.id !== id))
  }, [])

  return { items: items === null ? null : sorted, error, setError, add, edit, toggleDone, remove }
}
