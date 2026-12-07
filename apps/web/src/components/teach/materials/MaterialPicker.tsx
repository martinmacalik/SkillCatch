import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronRight, Folder, FolderOpen, Search } from 'lucide-react'
import { cn } from '@/lib/cn'
import { fetchMyFolders, folderPath, materialIcon, type Material, type MaterialFolder } from '@/lib/teach-materials-queries'

/**
 * Dropdown: your library as a tree, like the Windows Explorer side panel — click a folder
 * to open it in place (▸ / ▾), pick a material. Typing searches across all folders.
 */
export function MaterialPicker({ materials, onPick, onClose, align = 'right' }: {
  materials: Material[]
  onPick: (m: Material) => void
  onClose: () => void
  align?: 'left' | 'right'
}) {
  const [q, setQ] = useState('')
  const [folders, setFolders] = useState<MaterialFolder[]>([])
  const [open, setOpen] = useState<Set<string>>(new Set())
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) onClose() }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [onClose])

  useEffect(() => {
    let alive = true
    fetchMyFolders().then(f => { if (alive) setFolders(f) }).catch(() => {})
    return () => { alive = false }
  }, [])

  const found = useMemo(() => {
    const t = q.trim().toLowerCase()
    return t ? materials.filter(m => m.title.toLowerCase().includes(t)) : null
  }, [materials, q])

  // a folder only makes sense here if something pickable is inside (at any depth)
  const nonEmpty = useMemo(() => {
    const out = new Set<string>()
    const byId = new Map(folders.map(f => [f.id, f]))
    for (const m of materials) {
      let cur = m.folder_id ? byId.get(m.folder_id) : undefined
      while (cur && !out.has(cur.id)) { out.add(cur.id); cur = cur.parent_id ? byId.get(cur.parent_id) : undefined }
    }
    return out
  }, [folders, materials])

  const toggle = (id: string) =>
    setOpen(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  const materialRow = (m: Material, depth: number, sub?: string) => {
    const { Icon, color } = materialIcon(m)
    return (
      <button
        key={m.id}
        type="button"
        onClick={() => onPick(m)}
        style={{ paddingLeft: 8 + depth * 16 + 18 }}
        className="flex w-full items-center gap-2.5 rounded-lg py-1.5 pr-2 text-left text-sm text-gray-700 transition hover:bg-purple-50"
      >
        <Icon className={`h-4 w-4 shrink-0 ${color.split(' ')[0]}`} />
        <span className="min-w-0 flex-1">
          <span className="block truncate">{m.title}</span>
          {sub && <span className="block truncate text-xs text-gray-400">{sub}</span>}
        </span>
      </button>
    )
  }

  // until folders load (or if one is gone), its materials show at the top level
  const known = useMemo(() => new Set(folders.map(f => f.id)), [folders])
  const parentOf = (m: Material) => (m.folder_id && known.has(m.folder_id) ? m.folder_id : null)

  const level = (parent: string | null, depth: number): ReactNode[] => {
    const rows: ReactNode[] = []
    for (const f of folders.filter(x => x.parent_id === parent && nonEmpty.has(x.id))) {
      const isOpen = open.has(f.id)
      rows.push(
        <button
          key={f.id}
          type="button"
          onClick={() => toggle(f.id)}
          style={{ paddingLeft: 8 + depth * 16 }}
          className="flex w-full items-center gap-1 rounded-lg py-1.5 pr-2 text-left text-sm font-medium text-gray-800 transition hover:bg-gray-50"
        >
          <ChevronRight className={cn('h-3.5 w-3.5 shrink-0 text-gray-400 transition', isOpen && 'rotate-90')} />
          {isOpen
            ? <FolderOpen className="h-4 w-4 shrink-0 fill-amber-100 text-amber-500" />
            : <Folder className="h-4 w-4 shrink-0 fill-amber-100 text-amber-500" />}
          <span className="ml-1.5 min-w-0 flex-1 truncate">{f.name}</span>
        </button>,
      )
      if (isOpen) rows.push(...level(f.id, depth + 1))
    }
    for (const m of materials.filter(x => parentOf(x) === parent)) rows.push(materialRow(m, depth))
    return rows
  }

  return (
    <div
      ref={ref}
      className={`absolute top-full z-40 mt-1 flex w-80 flex-col gap-1 rounded-2xl border border-gray-100 bg-white p-2 shadow-xl ${align === 'right' ? 'right-0' : 'left-0'}`}
    >
      <div className="flex items-center gap-2 rounded-xl bg-gray-50 px-3 py-2">
        <Search className="h-4 w-4 text-gray-400" />
        <input
          autoFocus
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder="Search your materials…"
          className="w-full bg-transparent text-sm outline-none placeholder:text-gray-400"
        />
      </div>
      <div className="max-h-72 overflow-y-auto">
        {materials.length === 0 ? (
          <p className="px-3 py-4 text-center text-xs text-gray-400">Your library is empty. Create materials on the Teach page.</p>
        ) : found ? (
          found.length === 0
            ? <p className="px-3 py-4 text-center text-xs text-gray-400">No material matches.</p>
            : found.map(m => materialRow(m, 0, folderPath(folders, m.folder_id).map(f => f.name).join(' › ') || undefined))
        ) : (
          level(null, 0)
        )}
      </div>
    </div>
  )
}
