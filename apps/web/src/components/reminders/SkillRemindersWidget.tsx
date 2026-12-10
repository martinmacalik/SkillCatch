import { useState } from 'react'
import { Plus } from 'lucide-react'
import { ReminderForm } from './ReminderForm'
import { ReminderRow } from './ReminderRow'
import { useReminders } from './useReminders'

/**
 * Learn sidebar: your reminders for this skill, where you actually learn it.
 * New ones are tied to this skill automatically. Mount with key={skillNodeId}.
 */
export function SkillRemindersWidget({ skillNodeId }: { skillNodeId: string }) {
  const own = useReminders(skillNodeId)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)

  if (own.items === null && !own.error) return null // loading: don't flash an empty box

  return (
    <div className="rounded-2xl bg-white p-5">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-base font-semibold text-gray-900">Reminders</h3>
        <button
          type="button"
          onClick={() => { setAdding(true); setEditing(null) }}
          title="Add a reminder for this skill"
          className="flex h-7 w-7 items-center justify-center rounded-full text-gray-500 transition hover:bg-purple-50 hover:text-purple-700"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      {own.error && <p className="mb-2 text-xs text-red-600">{own.error}</p>}

      {adding && (
        <div className="mb-2">
          <ReminderForm
            fixedSkillId={skillNodeId}
            onCancel={() => setAdding(false)}
            onSubmit={async input => { await own.add(input); setAdding(false) }}
          />
        </div>
      )}

      {own.items && own.items.length === 0 && !adding ? (
        <p className="text-xs text-gray-400">Nothing for this skill.</p>
      ) : (
        <ul className="-mx-1.5 flex flex-col gap-0.5">
          {(own.items ?? []).map(r =>
            editing === r.id ? (
              <li key={r.id} className="px-1.5 py-1">
                <ReminderForm
                  fixedSkillId={skillNodeId}
                  initial={r}
                  onCancel={() => setEditing(null)}
                  onSubmit={async input => { await own.edit(r.id, input); setEditing(null) }}
                />
              </li>
            ) : (
              <ReminderRow
                key={r.id}
                r={r}
                onToggle={() => own.toggleDone(r)}
                onEdit={() => { setEditing(r.id); setAdding(false) }}
                onDelete={() => { own.remove(r.id).catch(err => own.setError(err instanceof Error ? err.message : 'Could not delete.')) }}
              />
            ),
          )}
        </ul>
      )}
    </div>
  )
}
