import { useEffect, useState } from 'react'
import { LearningBlockRenderer } from '@/components/learn/LearningBlockRenderer'
import { fetchMaterial, materialIcon, type Material, type MaterialBlock } from '@/lib/teach-materials-queries'
import { Modal } from '@/components/teach/assignments/Modal'
import { FilePreview } from './FilePreview'

/** Renders a material's blocks with the same components as a Learn page. */
export function MaterialBlocks({ blocks }: { blocks: MaterialBlock[] }) {
  if (blocks.length === 0) return <p className="py-6 text-center text-sm text-gray-400">This material is empty.</p>
  return (
    <div className="flex flex-col">
      {blocks.map((b, i) => (
        <div key={b.id} className={b.type === 'heading' && i > 0 ? 'pt-6 pb-1' : 'py-2'}>
          {/* LearningBlockRenderer expects a Learn row; page_id / sort_order aren't used for drawing */}
          <LearningBlockRenderer block={{ ...b, page_id: '', sort_order: i }} />
        </div>
      ))}
    </div>
  )
}

/** Read-only dialog for one material (students, and teachers opening an attachment). */
export function MaterialReaderModal({ materialId, subtitle, onClose }: { materialId: string; subtitle?: string; onClose: () => void }) {
  // undefined = loading, null = gone / not visible
  const [m, setM] = useState<Material | null | undefined>(undefined)

  useEffect(() => {
    let alive = true
    fetchMaterial(materialId)
      .then(x => { if (alive) setM(x) })
      .catch(() => { if (alive) setM(null) })
    return () => { alive = false }
  }, [materialId])

  if (m === null) {
    return (
      <Modal title="Material" onClose={onClose}>
        <p className="px-5 py-10 text-center text-sm text-gray-500">This material is no longer available.</p>
      </Modal>
    )
  }

  const info = m ? materialIcon(m) : null
  return (
    <Modal
      wide={m?.kind === 'file'}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          {info && <info.Icon className={`h-4 w-4 shrink-0 ${info.color.split(' ')[0]}`} />}
          <span className="truncate">{m?.title ?? 'Loading…'}</span>
        </span>
      }
    >
      {m && (
        <div className="px-5 py-4">
          {subtitle && <p className="mb-2 text-xs text-gray-500">{subtitle}</p>}
          {m.kind === 'file' ? <FilePreview m={m} /> : <MaterialBlocks blocks={m.blocks} />}
        </div>
      )}
    </Modal>
  )
}
