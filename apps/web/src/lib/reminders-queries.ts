import { supabase } from './supabaseClient'

/*
 * Dashboard "Reminders" (migration 20261210001).
 *   own reminders   → table user_reminders, plain CRUD through RLS (owner only)
 *   automatic items → RPC my_dashboard_tasks (teacher's assignments, reviews, join requests)
 */

export interface Reminder {
  id: string
  title: string
  skill_node_id: string | null
  /** YYYY-MM-DD, the user's own calendar day */
  due_date: string | null
  /** HH:MM:SS, only with a date */
  due_time: string | null
  done_at: string | null
  created_at: string
}

export type DashboardTask =
  | { kind: 'assignment'; ref_id: string; title: string; skill_node_id: string; skill_name: string; due_at: string; status: 'not_started' | 'returned' }
  | { kind: 'to_review' | 'requests'; skill_node_id: string; skill_name: string; count: number }

const COLUMNS = 'id, title, skill_node_id, due_date, due_time, done_at, created_at'

function fail(error: { message?: string } | null): never {
  throw new Error(error?.message || 'Something went wrong.')
}

/** open reminders; skillNodeId → only that skill's */
export async function fetchReminders(skillNodeId?: string): Promise<Reminder[]> {
  let q = supabase.from('user_reminders').select(COLUMNS).is('done_at', null)
  if (skillNodeId) q = q.eq('skill_node_id', skillNodeId)
  const { data, error } = await q
  if (error) fail(error)
  return (data ?? []) as Reminder[]
}

export interface ReminderInput {
  title: string
  skill_node_id: string | null
  due_date: string | null
  due_time: string | null
}

export async function createReminder(userId: string, input: ReminderInput): Promise<Reminder> {
  const { data, error } = await supabase
    .from('user_reminders')
    .insert({ user_id: userId, ...input })
    .select(COLUMNS)
    .single()
  if (error) fail(error)
  return data as Reminder
}

export async function updateReminder(id: string, patch: Partial<ReminderInput> & { done_at?: string | null }): Promise<void> {
  const { error } = await supabase.from('user_reminders').update(patch).eq('id', id)
  if (error) fail(error)
}

export async function deleteReminder(id: string): Promise<void> {
  const { error } = await supabase.from('user_reminders').delete().eq('id', id)
  if (error) fail(error)
}

export async function fetchDashboardTasks(): Promise<DashboardTask[]> {
  const { data, error } = await supabase.rpc('my_dashboard_tasks')
  if (error) fail(error)
  return (data ?? []) as DashboardTask[]
}

// ── dates ─────────────────────────────────────────────────────────────────

/** today as YYYY-MM-DD in the browser's time zone */
export function localToday(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** sort key: when it's due (no date = last), as a comparable string */
export function reminderSortKey(r: Pick<Reminder, 'due_date' | 'due_time'>): string {
  return r.due_date ? `${r.due_date}T${r.due_time ?? '23:59:59'}` : '9999'
}

/** a reminder is overdue once its day (or its time on that day) has passed */
export function isOverdue(r: Pick<Reminder, 'due_date' | 'due_time'>, now = new Date()): boolean {
  if (!r.due_date) return false
  const [y, m, d] = r.due_date.split('-').map(Number)
  const [hh, mm] = (r.due_time ?? '23:59').split(':').map(Number)
  return new Date(y, m - 1, d, hh, mm).getTime() < now.getTime()
}

/** "Today 17:00", "Tomorrow", "Fri 12 Dec 9:30" */
export function formatReminderDue(date: string, time: string | null): string {
  const [y, m, d] = date.split('-').map(Number)
  const day = new Date(y, m - 1, d)
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const diff = Math.round((day.getTime() - today.getTime()) / 86_400_000)
  const label =
    diff === 0 ? 'Today'
    : diff === 1 ? 'Tomorrow'
    : diff === -1 ? 'Yesterday'
    : day.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
  return time ? `${label} ${time.slice(0, 5)}` : label
}
