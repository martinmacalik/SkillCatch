import { useRef, useState } from 'react'
import { Share2, Trash2 } from 'lucide-react'
import { closestCenter, DndContext, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { arrayMove, SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { cn } from '@/lib/cn'
import type { BlockType } from '@/lib/learn-queries'
import type { ClassOverview } from '@/lib/teach-assignments-queries'
import {
  deleteMaterial,
  MATERIAL_KINDS,
  MAX_MATERIAL_BLOCKS,
  updateMaterial,
  type Material,
  type MaterialBlock,
} from '@/lib/teach-materials-queries'
import { AddBlockMenu } from '@/components/learn/AddBlockMenu'
import { EditableBlockRow } from '@/components/learn/EditableBlockRow'
import { BLOCK_TEMPLATES } from '@/components/learn/editors/templates'
import { Modal } from '@/components/teach/assignments/Modal'
import { FilePreview } from './FilePreview'

interface Props {
  material: Material
  /** the teacher's classes, for the skill tag */
  classes: ClassOverview[]
  onClose: () => void
  /** after any saved change, so the library list shows the new title / date */
  onChanged: (m: Material) => void
  onDeleted: () => void
  onShare: () => void
}

/**
 * Same inline editors as a Learn page (BlockEditor via EditableBlockRow), but the
 * blocks live in one jsonb column → every change saves the whole list, one write
 * after another (a queue), so a slow save can never overwrite a newer one.
 */
export function MaterialEditorModal({ material, classes, onClose, onChanged, onDeleted, onShare }: Props) {
  const [m, setM] = useState(material)
  // the latest version, readable right away (two quick edits — blur + click — in one tick
  // must build on each other; state from the last render could already be stale)
  const latest = useRef(material)
  const [title, setTitle] = useState(material.title)
  const [autoFocusId, setAutoFocusId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const queue = useRef<Promise<void>>(Promise.resolve())
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }))
  const isFile = material.kind === 'file'

  const save = (patch: Partial<Pick<Material, 'title' | 'kind' | 'skill_node_id' | 'blocks'>>) => {
    const next = { ...latest.current, ...patch, updated_at: new Date().toISOString() }
    // the DB caps the blocks column (~200 kB): say so instead of failing every later save
    if (patch.blocks && JSON.stringify(next.blocks).length > 190_000) {
      setError('This material is too long to save. Split it into two materials.')
      return
    }
    latest.current = next
    setM(next)
    onChanged(next)
    // always send every editable field: a write that failed earlier is healed by the next one
    const { title, kind, skill_node_id, blocks } = next
    queue.current = queue.current
      .then(() => updateMaterial(material.id, { title, kind, skill_node_id, blocks }))
      .then(() => setError(null))
      .catch(e => setError(e instanceof Error ? e.message : 'Could not save.'))
  }

  // Editors save on blur. Escape / a backdrop click unmount the dialog while a field is
  // still focused, and then no blur event ever fires → blur it ourselves first.
  const close = () => {
    ;(document.activeElement as HTMLElement | null)?.blur()
    onClose()
  }

  const setBlocks = (fn: (b: MaterialBlock[]) => MaterialBlock[]) => save({ blocks: fn(latest.current.blocks) })

  const addBlock = (type: BlockType) => {
    if (m.blocks.length >= MAX_MATERIAL_BLOCKS) return
    const id = crypto.randomUUID()
    setAutoFocusId(id)
    setBlocks(b => [...b, { id, type, content: BLOCK_TEMPLATES[type] }])
  }

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    setBlocks(b => {
      const from = b.findIndex(x => x.id === active.id)
      const to = b.findIndex(x => x.id === over.id)
      return from < 0 || to < 0 ? b : arrayMove(b, from, to)
    })
  }

  const remove = async () => {
    if (!confirm('Delete this material? Students lose access, and assignments that attach it show it as unavailable.')) return
    try {
      await queue.current
      await deleteMaterial(material.id, material.file_path)
      onDeleted()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete.')
    }
  }

  return (
    <Modal
      wide
      onClose={close}
      title={
        <input
          value={title}
          onChange={e => setTitle(e.target.value.slice(0, 120))}
          onBlur={() => {
            const t = title.trim()
            if (!t) { setTitle(m.title); return } // a title is required
            if (t !== m.title) save({ title: t })
          }}
          onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
          placeholder="Material title"
          className="w-full bg-transparent text-base font-semibold text-gray-900 outline-none placeholder:text-gray-300"
        />
      }
    >
      <div className={cn('flex flex-col gap-4 px-5 py-4', !isFile && 'pl-12')}>
        {/* kind + skill tag */}
        <div className="flex flex-wrap items-center gap-2">
          {!isFile && MATERIAL_KINDS.map(k => (
            <button
              key={k.kind}
              type="button"
              onClick={() => save({ kind: k.kind })}
              className={cn(
                'flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition',
                m.kind === k.kind ? 'bg-purple-700 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200',
              )}
            >
              <k.Icon className="h-3.5 w-3.5" /> {k.label}
            </button>
          ))}
          <select
            value={m.skill_node_id ?? ''}
            onChange={e => save({ skill_node_id: e.target.value || null })}
            className="ml-auto rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs text-gray-600 outline-none"
            title="Which skill this material is about (for your filter)"
          >
            <option value="">No skill</option>
            {classes.map(c => <option key={c.skill_node_id} value={c.skill_node_id}>{c.skill_name}</option>)}
          </select>
        </div>

        {isFile ? (
          <FilePreview m={m} />
        ) : (
          <>
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={m.blocks.map(b => b.id)} strategy={verticalListSortingStrategy}>
                <div className="flex flex-col gap-1">
                  {m.blocks.map((b, i) => (
                    <EditableBlockRow
                      key={b.id}
                      block={{ ...b, page_id: '', sort_order: i }}
                      autoFocus={b.id === autoFocusId}
                      onChange={content => setBlocks(list => list.map(x => (x.id === b.id ? { ...x, content } : x)))}
                      onDelete={() => setBlocks(list => list.filter(x => x.id !== b.id))}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>

            {m.blocks.length < MAX_MATERIAL_BLOCKS ? (
              <AddBlockMenu onAdd={addBlock} showRewards={false} />
            ) : (
              <p className="text-center text-xs text-gray-400">A material can have up to {MAX_MATERIAL_BLOCKS} blocks.</p>
            )}
          </>
        )}

        {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}

        <div className="flex items-center gap-2 border-t border-gray-100 pt-4">
          <button
            type="button"
            onClick={() => void remove()}
            className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm text-gray-500 transition hover:bg-red-50 hover:text-red-600"
          >
            <Trash2 className="h-4 w-4" /> Delete
          </button>
          <span className="ml-auto text-xs text-gray-400">Changes save automatically</span>
          <button
            type="button"
            onClick={onShare}
            className="flex items-center gap-1.5 rounded-xl bg-gray-100 px-4 py-2 text-sm font-semibold text-gray-700 transition hover:bg-purple-50 hover:text-purple-700"
          >
            <Share2 className="h-4 w-4" /> Share…
          </button>
          <button
            type="button"
            onClick={close}
            className="rounded-xl bg-purple-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-purple-800"
          >
            Done
          </button>
        </div>
      </div>
    </Modal>
  )
}
