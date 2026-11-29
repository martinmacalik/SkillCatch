import { useEffect, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { useAuth } from '@/contexts/AuthProvider'
import { fetchClassesOverview, type ClassOverview } from '@/lib/teach-assignments-queries'
import {
  fetchClassMaterials,
  fetchMyLibrary,
  kindInfo,
  unshareMaterial,
  type ClassMaterialRow,
  type Material,
} from '@/lib/teach-materials-queries'
import { MaterialPicker } from './MaterialPicker'
import { MaterialReaderModal } from './MaterialReader'
import { ShareMaterialModal } from './ShareMaterialModal'

/** Class page → Materials: what this class (or someone in it) has been given. */
export function ClassMaterialsTab({ skillNodeId, licensed }: { skillNodeId: string; licensed: boolean }) {
  const { session } = useAuth()
  const userId = session?.user.id
  const [rows, setRows] = useState<ClassMaterialRow[] | null>(null)
  const [library, setLibrary] = useState<Material[]>([])
  const [classes, setClasses] = useState<ClassOverview[]>([])
  const [picking, setPicking] = useState(false)
  const [sharing, setSharing] = useState<Material | null>(null)
  const [reading, setReading] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!userId) return
    let alive = true
    Promise.all([fetchClassMaterials(skillNodeId), fetchMyLibrary(userId), fetchClassesOverview()])
      .then(([r, lib, cls]) => { if (alive) { setRows(r); setLibrary(lib); setClasses(cls); setError(null) } })
      .catch(e => { if (alive) setError(e instanceof Error ? e.message : 'Could not load materials.') })
    return () => { alive = false }
  }, [skillNodeId, userId, version])

  const unshare = async (shareId: string) => {
    try {
      await unshareMaterial(shareId)
      setVersion(v => v + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not remove.')
    }
  }

  return (
    <section className="rounded-2xl bg-white p-5">
      <div className="mb-3 flex items-center gap-2">
        <h2 className="flex-1 text-base font-semibold text-gray-900">Materials</h2>
        {licensed && (
          <div className="relative">
            <button
              onClick={() => setPicking(true)}
              className="flex items-center gap-1.5 rounded-xl bg-gray-100 px-3 py-1.5 text-xs font-semibold text-gray-700 transition hover:bg-purple-50 hover:text-purple-700"
            >
              <Plus className="h-3.5 w-3.5" /> Share material
            </button>
            {picking && (
              <MaterialPicker
                materials={library}
                onPick={m => { setPicking(false); setSharing(m) }}
                onClose={() => setPicking(false)}
              />
            )}
          </div>
        )}
      </div>

      {error && <p className="mb-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      {rows === null ? (
        <p className="py-8 text-center text-sm text-gray-400">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-gray-400">Nothing shared with this class yet.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-gray-100">
          {rows.map(r => {
            const { Icon, label } = kindInfo(r.kind)
            return (
              <li key={r.share_id} className="flex items-center gap-3 py-2.5">
                <button onClick={() => setReading(r.material_id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-purple-50 text-purple-700" title={label}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-gray-900">{r.title}</span>
                    <span className="block text-xs text-gray-400">
                      {r.student_name ? `Only ${r.student_name}` : 'Whole class'} · {new Date(r.shared_at).toLocaleDateString()}
                    </span>
                  </span>
                </button>
                <button onClick={() => void unshare(r.share_id)} title="Stop sharing" className="rounded-md p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600">
                  <X className="h-4 w-4" />
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {sharing && (
        <ShareMaterialModal
          materialId={sharing.id}
          materialTitle={sharing.title}
          classes={classes}
          initialSkillId={skillNodeId}
          onClose={() => setSharing(null)}
          onChanged={() => setVersion(v => v + 1)}
        />
      )}
      {reading && <MaterialReaderModal materialId={reading} onClose={() => setReading(null)} />}
    </section>
  )
}
