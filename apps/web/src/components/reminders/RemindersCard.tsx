import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ClipboardCheck, GraduationCap, Plus, UserPlus } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useAuth } from '@/contexts/AuthProvider'
import { getTrackableSkills, type TrackableSkill } from '@/lib/timer-queries'
import { formatDue } from '@/lib/teach-assignments-queries'
import { fetchDashboardTasks, reminderSortKey, type DashboardTask, type Reminder } from '@/lib/reminders-queries'
import { ReminderForm } from './ReminderForm'
import { ReminderRow } from './ReminderRow'
import { useReminders } from './useReminders'

type Assignment = Extract<DashboardTask, { kind: 'assignment' }>
type Counted = Extract<DashboardTask, { kind: 'to_review' | 'requests' }>

/**
 * Dashboard "Reminders":
 *   1. teacher items (submissions to review, join requests) — need you now, no date
 *   2. dated items, soonest first: your teacher's assignments + your own reminders
 *   3. your undated reminders
 * Automatic items have no checkbox: they go away once handed in / reviewed / answered.
 */
export function RemindersCard({ className }: { className?: string }) {
  const { session } = useAuth()
  const userId = session?.user.id
  const own = useReminders()
  const [tasks, setTasks] = useState<DashboardTask[]>([])
  const [skills, setSkills] = useState<TrackableSkill[]>([])
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)

  useEffect(() => {
    if (!userId) return
    let alive = true
    fetchDashboardTasks().then(t => { if (alive) setTasks(t) }).catch(() => {}) // the card still works without them
    getTrackableSkills(userId).then(s => { if (alive) setSkills(s) }).catch(() => {})
    return () => { alive = false }
  }, [userId])

  const skillName = (id: string | null) => (id ? skills.find(s => s.id === id)?.name : undefined)

  const { counted, timeline } = useMemo(() => {
    const counted = tasks.filter((t): t is Counted => t.kind !== 'assignment')
    const assignments = tasks.filter((t): t is Assignment => t.kind === 'assignment')
    // one list of dated things, sorted by when they're due (assignment due_at → local time)
    type Entry = { key: string; sort: string; a?: Assignment; r?: Reminder }
    const entries: Entry[] = [
      ...assignments.map(a => ({ key: `a-${a.ref_id}`, sort: localIso(a.due_at), a })),
      ...(own.items ?? []).map(r => ({ key: `r-${r.id}`, sort: reminderSortKey(r), r })),
    ]
    entries.sort((x, y) => x.sort.localeCompare(y.sort))
    return { counted, timeline: entries }
  }, [tasks, own.items])

  const empty = own.items !== null && counted.length === 0 && timeline.length === 0

  return (
    <div className={cn('flex min-h-36 flex-col rounded-2xl bg-white p-6', className)}>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-base font-semibold text-gray-900">Reminders</h3>
        <button
          type="button"
          onClick={() => { setAdding(true); setEditing(null) }}
          title="Add a reminder"
          className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 text-gray-700 transition hover:bg-purple-50 hover:text-purple-700"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      {own.error && <p className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{own.error}</p>}

      <div className="-mx-1.5 min-h-0 flex-1 overflow-y-auto px-1.5">
        {adding && (
          <div className="mb-2">
            <ReminderForm
              skills={skills}
              onCancel={() => setAdding(false)}
              onSubmit={async input => { await own.add(input); setAdding(false) }}
            />
          </div>
        )}

        {empty && !adding ? (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="flex h-full min-h-24 w-full flex-col items-center justify-center gap-1 rounded-xl text-center transition hover:bg-gray-50"
          >
            <span className="text-sm text-gray-400">No reminders</span>
            <span className="text-xs font-medium text-purple-700">+ Add one</span>
          </button>
        ) : (
          <ul className="flex flex-col gap-0.5">
            {counted.map(t => (
              <li key={`${t.kind}-${t.skill_node_id}`}>
                <Link
                  to={t.kind === 'to_review' ? `/dashboard/teach/class/${t.skill_node_id}` : '/dashboard/teach'}
                  className="flex items-center gap-2.5 rounded-lg px-1.5 py-1.5 transition hover:bg-gray-50"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-amber-50 text-amber-600">
                    {t.kind === 'to_review' ? <ClipboardCheck className="h-3.5 w-3.5" /> : <UserPlus className="h-3.5 w-3.5" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-gray-900">
                      {t.kind === 'to_review'
                        ? `${t.count} ${t.count === 1 ? 'submission' : 'submissions'} to review`
                        : `${t.count} ${t.count === 1 ? 'student wants' : 'students want'} to join`}
                    </span>
                    <span className="block truncate text-xs text-gray-400">{t.skill_name}</span>
                  </span>
                </Link>
              </li>
            ))}

            {timeline.map(e =>
              e.a ? (
                <li key={e.key}>
                  <Link
                    to={`/dashboard/learn/${e.a.skill_node_id}?assignment=${e.a.ref_id}`}
                    className="flex items-start gap-2.5 rounded-lg px-1.5 py-1.5 transition hover:bg-gray-50"
                  >
                    <span className="mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md bg-purple-100 text-purple-700" title="From your teacher">
                      <GraduationCap className="h-3 w-3" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm break-words text-gray-900">
                        {e.a.title}
                        {e.a.status === 'returned' && <span className="ml-1.5 text-xs font-medium text-amber-600">returned</span>}
                      </span>
                      <span className="mt-0.5 flex flex-wrap gap-x-2 text-xs">
                        <span className={cn(new Date(e.a.due_at) < new Date() ? 'font-semibold text-red-600' : 'text-gray-400')}>
                          {formatDue(e.a.due_at)}
                        </span>
                        <span className="truncate text-gray-400">{e.a.skill_name}</span>
                      </span>
                    </span>
                  </Link>
                </li>
              ) : e.r && editing === e.r.id ? (
                <li key={e.key} className="py-1">
                  <ReminderForm
                    skills={skills}
                    initial={e.r}
                    onCancel={() => setEditing(null)}
                    onSubmit={async input => { await own.edit(e.r!.id, input); setEditing(null) }}
                  />
                </li>
              ) : e.r ? (
                <ReminderRow
                  key={e.key}
                  r={e.r}
                  skillName={skillName(e.r.skill_node_id)}
                  onToggle={() => own.toggleDone(e.r!)}
                  onEdit={() => { setEditing(e.r!.id); setAdding(false) }}
                  onDelete={() => { own.remove(e.r!.id).catch(err => own.setError(err instanceof Error ? err.message : 'Could not delete.')) }}
                />
              ) : null,
            )}
          </ul>
        )}
      </div>
    </div>
  )
}

/** an instant → the same "YYYY-MM-DDTHH:MM" shape as reminderSortKey, in local time */
function localIso(iso: string): string {
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:00`
}
