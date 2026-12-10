import { Link } from 'react-router-dom'
import { Check, Pencil, Trash2 } from 'lucide-react'
import { cn } from '@/lib/cn'
import { formatReminderDue, isOverdue, type Reminder } from '@/lib/reminders-queries'

/** One own reminder: checkbox, text, skill chip (→ its Learn page), due label; edit / delete on hover. */
export function ReminderRow({ r, skillName, onToggle, onEdit, onDelete }: {
  r: Reminder
  /** shown as a chip; leave out on the skill's own Learn page */
  skillName?: string
  onToggle: () => void
  onEdit: () => void
  onDelete: () => void
}) {
  const done = !!r.done_at
  const late = !done && isOverdue(r)
  return (
    <li className="group flex items-start gap-2.5 rounded-lg px-1.5 py-1.5 transition hover:bg-gray-50">
      <button
        type="button"
        onClick={onToggle}
        title={done ? 'Undo' : 'Mark done'}
        className={cn(
          'mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md border-2 transition',
          done ? 'border-purple-600 bg-purple-600 text-white' : 'border-gray-300 hover:border-purple-500',
        )}
      >
        {done && <Check className="h-3 w-3" strokeWidth={3} />}
      </button>
      <div className="min-w-0 flex-1">
        <p className={cn('text-sm break-words text-gray-900', done && 'text-gray-400 line-through')}>{r.title}</p>
        {(r.due_date || (skillName && r.skill_node_id)) && (
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
            {r.due_date && (
              <span className={cn(late ? 'font-semibold text-red-600' : 'text-gray-400')}>
                {formatReminderDue(r.due_date, r.due_time)}
              </span>
            )}
            {skillName && r.skill_node_id && (
              <Link to={`/dashboard/learn/${r.skill_node_id}`} className="truncate rounded-full bg-purple-50 px-2 py-0.5 font-medium text-purple-700 hover:bg-purple-100">
                {skillName}
              </Link>
            )}
          </div>
        )}
      </div>
      {!done && (
        // always visible on phones (no hover there), on hover from sm up
        <div className="flex shrink-0 transition sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
          <button type="button" onClick={onEdit} title="Edit" className="rounded-md p-1 text-gray-400 hover:bg-gray-200 hover:text-gray-700">
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={onDelete} title="Delete" className="rounded-md p-1 text-gray-400 hover:bg-red-50 hover:text-red-600">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </li>
  )
}
