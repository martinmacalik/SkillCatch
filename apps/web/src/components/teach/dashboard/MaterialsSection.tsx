import { useEffect, useState } from 'react'
import { Library, Plus } from 'lucide-react'
import { cn } from '@/lib/cn'
import { fetchClassesOverview, type ClassOverview } from '@/lib/teach-assignments-queries'
import { createMaterial, fetchMyLibrary, kindInfo, type Material } from '@/lib/teach-materials-queries'
import { MaterialEditorModal } from '@/components/teach/materials/MaterialEditorModal'
import { ShareMaterialModal } from '@/components/teach/materials/ShareMaterialModal'

/**
 * The teacher's library: write a material once (Learn-style blocks), then share it
 * with classes or students, or attach it to assignments.
 */
export function MaterialsSection({ userId }: { userId: string }) {
  const [items, setItems] = useState<Material[] | null>(null)
  const [classes, setClasses] = useState<ClassOverview[]>([])
  const [filter, setFilter] = useState<string | 'all'>('all')
  const [editing, setEditing] = useState<Material | null>(null)
  const [sharing, setSharing] = useState<Material | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    Promise.all([fetchMyLibrary(userId), fetchClassesOverview()])
      .then(([lib, cls]) => { if (alive) { setItems(lib); setClasses(cls) } })
      .catch(e => { if (alive) setError(e instanceof Error ? e.message : 'Could not load materials.') })
    return () => { alive = false }
  }, [userId])

  const create = async () => {
    try {
      const m = await createMaterial(userId, 'Untitled material', 'lesson', filter === 'all' ? null : filter)
      setItems(list => [m, ...(list ?? [])])
      setEditing(m)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create the material.')
    }
  }

  // newest change first, like the database order
  const replace = (m: Material) =>
    setItems(list => [m, ...(list ?? []).filter(x => x.id !== m.id)])

  const tagged = new Set((items ?? []).map(m => m.skill_node_id).filter(Boolean))
  const chips = classes.filter(c => tagged.has(c.skill_node_id))
  const shown = (items ?? []).filter(m => filter === 'all' || m.skill_node_id === filter)
  const skillName = (id: string | null) => classes.find(c => c.skill_node_id === id)?.skill_name

  return (
    <section className="rounded-2xl bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-gray-900">Materials</h3>
          <p className="mt-0.5 text-sm text-gray-500">Write it once, share it with any class or attach it to assignments.</p>
        </div>
        <button
          type="button"
          onClick={() => void create()}
          className="flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-purple-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-purple-800"
        >
          <Plus className="h-4 w-4" /> New material
        </button>
      </div>

      {chips.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {[{ id: 'all', name: 'All' }, ...chips.map(c => ({ id: c.skill_node_id, name: c.skill_name }))].map(c => (
            <button
              key={c.id}
              onClick={() => setFilter(c.id)}
              className={cn(
                'rounded-full px-3 py-1 text-xs font-medium transition',
                filter === c.id ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200',
              )}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      {error && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      {items === null ? (
        !error && <p className="py-8 text-center text-sm text-gray-400">Loading…</p>
      ) : shown.length === 0 ? (
        <div className="mt-4 flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-gray-200 px-6 py-8 text-center">
          <Library className="h-6 w-6 text-gray-300" />
          <p className="max-w-sm text-sm text-gray-500">
            {items.length === 0 ? 'No materials yet. Create a lesson, a video guide or an exercise.' : 'Nothing tagged with this skill.'}
          </p>
        </div>
      ) : (
        <ul className="mt-4 flex flex-col divide-y divide-gray-100">
          {shown.map(m => {
            const { Icon, label } = kindInfo(m.kind)
            return (
              <li key={m.id}>
                <button
                  onClick={() => setEditing(m)}
                  className="flex w-full items-center gap-3 py-3 text-left transition hover:bg-gray-50"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-purple-50 text-purple-700" title={label}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-gray-900">{m.title}</span>
                    <span className="block text-xs text-gray-400">
                      {[label, skillName(m.skill_node_id), `${m.blocks.length} ${m.blocks.length === 1 ? 'block' : 'blocks'}`]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-gray-400">{new Date(m.updated_at).toLocaleDateString()}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {editing && (
        <MaterialEditorModal
          key={editing.id}
          material={editing}
          classes={classes}
          onClose={() => setEditing(null)}
          onChanged={replace}
          onDeleted={() => {
            setItems(list => (list ?? []).filter(x => x.id !== editing.id))
            setEditing(null)
          }}
          onShare={() => setSharing(items?.find(x => x.id === editing.id) ?? editing)}
        />
      )}
      {sharing && (
        <ShareMaterialModal
          materialId={sharing.id}
          materialTitle={sharing.title}
          classes={classes}
          initialSkillId={sharing.skill_node_id && classes.some(c => c.skill_node_id === sharing.skill_node_id && c.licensed) ? sharing.skill_node_id : undefined}
          onClose={() => setSharing(null)}
        />
      )}
    </section>
  )
}
