import { useEffect, useMemo, useState } from 'react'
import { Users, X } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useTeacherStudents } from '@/hooks/useTeacherStudents'
import { personName } from '@/lib/teacher-students-queries'
import type { ClassOverview } from '@/lib/teach-assignments-queries'
import { fetchMaterialShares, shareMaterial, unshareMaterial, type MaterialShare } from '@/lib/teach-materials-queries'
import { Modal } from '@/components/teach/assignments/Modal'

interface Props {
  materialId: string
  materialTitle: string
  classes: ClassOverview[]
  /** preselect a class (opened from a class page) */
  initialSkillId?: string
  onClose: () => void
  onChanged?: () => void
}

/** Share with a whole class or with picked students; lists current shares with ×. */
export function ShareMaterialModal({ materialId, materialTitle, classes, initialSkillId, onClose, onChanged }: Props) {
  const shareable = classes.filter(c => c.licensed)
  const [skillId, setSkillId] = useState(initialSkillId ?? shareable[0]?.skill_node_id ?? '')
  const [whole, setWhole] = useState(true)
  const [picked, setPicked] = useState<string[]>([])
  const [shares, setShares] = useState<MaterialShare[] | null>(null)
  const [version, setVersion] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { students: all } = useTeacherStudents(true)
  const students = useMemo(() => all.filter(s => s.skill_node_id === skillId), [all, skillId])

  useEffect(() => {
    let alive = true
    fetchMaterialShares(materialId)
      .then(s => { if (alive) setShares(s) })
      .catch(() => { if (alive) setShares([]) })
    return () => { alive = false }
  }, [materialId, version])

  const share = async () => {
    setBusy(true)
    setError(null)
    try {
      await shareMaterial(materialId, skillId, whole ? [] : picked)
      setPicked([])
      setVersion(v => v + 1)
      onChanged?.()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not share.')
    } finally {
      setBusy(false)
    }
  }

  const unshare = async (id: string) => {
    try {
      await unshareMaterial(id)
      setVersion(v => v + 1)
      onChanged?.()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not remove.')
    }
  }

  return (
    <Modal title={<>Share <span className="text-gray-500">“{materialTitle}”</span></>} onClose={onClose}>
      <div className="flex flex-col gap-4 p-5">
        {shareable.length === 0 ? (
          <p className="text-sm text-gray-500">You can share once a skill on your license is approved.</p>
        ) : (
          <>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-gray-500">Class</span>
              <select
                value={skillId}
                onChange={e => { setSkillId(e.target.value); setPicked([]) }}
                className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-purple-400"
              >
                {shareable.map(c => (
                  <option key={c.skill_node_id} value={c.skill_node_id}>
                    {c.skill_name} · {c.students} {c.students === 1 ? 'student' : 'students'}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex gap-2">
              {[true, false].map(w => (
                <button
                  key={String(w)}
                  type="button"
                  onClick={() => setWhole(w)}
                  className={cn(
                    'rounded-xl border px-3 py-1.5 text-sm transition',
                    whole === w ? 'border-purple-600 bg-purple-50 font-semibold text-purple-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50',
                  )}
                >
                  {w ? 'Whole class' : 'Selected students'}
                </button>
              ))}
            </div>

            {whole ? (
              <p className="text-xs text-gray-400">Everyone in this class, including students who join later.</p>
            ) : students.length === 0 ? (
              <p className="text-xs text-gray-400">No students in this class yet.</p>
            ) : (
              <div className="flex max-h-48 flex-col overflow-y-auto rounded-xl border border-gray-100">
                {students.map(s => (
                  <label key={s.student_id} className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm hover:bg-gray-50">
                    <input
                      type="checkbox"
                      checked={picked.includes(s.student_id)}
                      onChange={() => setPicked(p => (p.includes(s.student_id) ? p.filter(x => x !== s.student_id) : [...p, s.student_id]))}
                      className="h-4 w-4 accent-purple-700"
                    />
                    {personName(s)}
                  </label>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={busy || !skillId || (!whole && picked.length === 0)}
              onClick={() => void share()}
              className="self-end rounded-xl bg-purple-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-purple-800 disabled:opacity-40"
            >
              {busy ? 'Sharing…' : 'Share'}
            </button>
          </>
        )}

        {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}

        <div className="border-t border-gray-100 pt-4">
          <p className="mb-2 text-xs font-semibold tracking-widest text-gray-400 uppercase">Shared with</p>
          {shares === null ? (
            <p className="text-xs text-gray-400">Loading…</p>
          ) : shares.length === 0 ? (
            <p className="text-xs text-gray-400">Not shared yet.</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {shares.map(s => (
                <li key={s.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-gray-50">
                  <Users className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                  <span className="min-w-0 flex-1 truncate">
                    {s.skill_name} · <span className="text-gray-500">{s.student_name ?? 'whole class'}</span>
                  </span>
                  <button onClick={() => void unshare(s.id)} title="Stop sharing" className="rounded-md p-1 text-gray-400 hover:bg-red-50 hover:text-red-600">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  )
}
