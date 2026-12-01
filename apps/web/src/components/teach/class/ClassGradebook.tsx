import { useEffect, useState } from 'react'
import { cn } from '@/lib/cn'
import {
  fetchClassGradebook,
  formatDue,
  STATE_LABELS,
  type ClassAssignmentRow,
  type GradebookCell,
} from '@/lib/teach-assignments-queries'
import { personName, type StudentOverview } from '@/lib/teacher-students-queries'
import { STATE_PILL } from '@/components/teach/assignments/state-styles'

/** short cell text; the full label is in the title tooltip and the legend */
const CELL_TEXT: Record<GradebookCell['state'], string> = {
  not_started: '–',
  submitted: 'Review',
  returned: 'Returned',
  done: 'Done',
}

/**
 * Class overview: students (rows) × assignments (columns, oldest on the left).
 * A cell click opens that student's thread in the assignment detail.
 * Reloads with `version` so a review in the detail shows up here.
 */
export function ClassGradebook({
  skillNodeId,
  students,
  assignments,
  version,
  onOpen,
}: {
  skillNodeId: string
  students: StudentOverview[]
  assignments: ClassAssignmentRow[] | null
  version: number
  onOpen: (assignmentId: string, studentId: string) => void
}) {
  const [cells, setCells] = useState<Map<string, GradebookCell> | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    fetchClassGradebook(skillNodeId)
      .then(c => { if (alive) { setCells(c); setError(null) } })
      .catch(e => { if (alive) setError(e instanceof Error ? e.message : 'Could not load the overview.') })
    return () => { alive = false }
  }, [skillNodeId, version])

  // class_assignments is newest first; a gradebook reads left → right in time
  const columns = assignments ? [...assignments].reverse() : null
  const loading = cells === null || columns === null

  return (
    <section className="rounded-2xl bg-white p-5">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="flex-1 text-base font-semibold text-gray-900">Overview</h2>
        <Legend />
      </div>

      {error && <p className="mb-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      {loading ? (
        !error && <p className="py-8 text-center text-sm text-gray-400">Loading…</p>
      ) : students.length === 0 || columns.length === 0 ? (
        <p className="py-8 text-center text-sm text-gray-400">
          {students.length === 0 ? 'No students in this class yet.' : 'No assignments yet.'}
        </p>
      ) : (
        // the table scrolls sideways inside the card; the name column stays put
        <div className="-mx-5 overflow-x-auto px-5">
          <table className="w-full border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 bg-white pb-2 pr-4 text-left text-xs font-medium text-gray-400">Student</th>
                {columns.map(a => (
                  <th key={a.id} className="min-w-28 max-w-40 px-1 pb-2 text-left align-bottom font-normal">
                    <span className="line-clamp-2 text-xs font-semibold text-gray-700" title={a.title}>{a.title}</span>
                    <span className={cn('block text-[11px]', a.due_at && new Date(a.due_at) < new Date() ? 'text-rose-600' : 'text-gray-400')}>
                      {a.due_at ? formatDue(a.due_at) : 'No due date'}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {students.map(s => (
                <tr key={s.student_id}>
                  <td className="sticky left-0 z-10 max-w-40 truncate border-t border-gray-100 bg-white py-2 pr-4 font-medium text-gray-900">
                    {personName(s)}
                  </td>
                  {columns.map(a => {
                    const c = cells.get(`${a.id}:${s.student_id}`)
                    return (
                      <td key={a.id} className="border-t border-gray-100 px-1 py-2">
                        {c ? (
                          <button
                            onClick={() => onOpen(a.id, s.student_id)}
                            title={`${STATE_LABELS[c.state]}${c.late ? ' · late' : ''}`}
                            className={cn(
                              'w-full rounded-lg px-2 py-1.5 text-xs font-semibold transition hover:ring-2 hover:ring-purple-200',
                              STATE_PILL[c.state],
                              c.late && 'ring-1 ring-rose-300',
                            )}
                          >
                            {CELL_TEXT[c.state]}
                            {c.late && <span className="ml-1 font-normal text-rose-600">late</span>}
                          </button>
                        ) : (
                          // picked-students assignment that doesn't include this student
                          <span className="block w-full px-2 py-1.5 text-center text-xs text-gray-300" title="Not assigned">·</span>
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function Legend() {
  return (
    <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
      {(['submitted', 'returned', 'done', 'not_started'] as const).map(s => (
        <span key={s} className={cn('rounded-full px-2 py-0.5', STATE_PILL[s])}>
          {s === 'submitted' ? 'To review' : STATE_LABELS[s]}
        </span>
      ))}
    </div>
  )
}
