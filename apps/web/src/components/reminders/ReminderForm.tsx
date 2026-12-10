import { useState } from 'react'
import { X } from 'lucide-react'
import type { TrackableSkill } from '@/lib/timer-queries'
import type { Reminder, ReminderInput } from '@/lib/reminders-queries'
import { SkillFilterCombobox } from '@/components/time-tracker/SkillFilterCombobox'

interface Props {
  /** the user's skills for the picker; leave out with fixedSkillId (Learn page) */
  skills?: TrackableSkill[]
  fixedSkillId?: string
  initial?: Reminder
  onSubmit: (input: ReminderInput) => Promise<void>
  onCancel: () => void
}

/** Add / edit a reminder inline: text, optional day + time, optional skill. Enter saves, Esc cancels. */
export function ReminderForm({ skills, fixedSkillId, initial, onSubmit, onCancel }: Props) {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [date, setDate] = useState(initial?.due_date ?? '')
  const [time, setTime] = useState(initial?.due_time?.slice(0, 5) ?? '')
  const [skill, setSkill] = useState(fixedSkillId ?? initial?.skill_node_id ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async () => {
    const t = title.trim()
    if (!t || busy) return
    setBusy(true)
    try {
      await onSubmit({
        title: t,
        skill_node_id: skill || null,
        due_date: date || null,
        due_time: date && time ? time : null, // a time without a day means nothing
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save.')
      setBusy(false)
    }
  }

  return (
    <form
      onSubmit={e => { e.preventDefault(); void save() }}
      onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onCancel() } }}
      className="flex flex-col gap-2 rounded-xl border border-purple-200 bg-purple-50/40 p-2.5"
    >
      <input
        autoFocus
        value={title}
        onChange={e => setTitle(e.target.value.slice(0, 200))}
        placeholder="Remind me to…"
        className="w-full bg-transparent px-1 text-sm text-gray-900 outline-none placeholder:text-gray-400"
      />
      <div className="flex flex-wrap items-center gap-1.5">
        <input
          type="date"
          value={date}
          onChange={e => setDate(e.target.value)}
          className="rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 outline-none focus:border-purple-400"
          title="Day (optional)"
        />
        <input
          type="time"
          value={time}
          disabled={!date}
          onChange={e => setTime(e.target.value)}
          className="rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 outline-none focus:border-purple-400 disabled:opacity-40"
          title={date ? 'Time (optional)' : 'Pick a day first'}
        />
        {date && (
          <button type="button" onClick={() => { setDate(''); setTime('') }} title="No date" className="rounded-md p-1 text-gray-400 hover:bg-gray-100">
            <X className="h-3.5 w-3.5" />
          </button>
        )}
        {skills && !fixedSkillId && (
          <SkillFilterCombobox skills={skills} value={skill} onChange={setSkill} emptyLabel="No skill" className="min-w-0 flex-1" />
        )}
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
      <div className="flex justify-end gap-1.5">
        <button type="button" onClick={onCancel} className="rounded-lg px-3 py-1.5 text-xs font-medium text-gray-500 hover:bg-gray-100">
          Cancel
        </button>
        <button
          type="submit"
          disabled={busy || !title.trim()}
          className="rounded-lg bg-purple-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-purple-800 disabled:opacity-40"
        >
          {initial ? 'Save' : 'Add'}
        </button>
      </div>
    </form>
  )
}
