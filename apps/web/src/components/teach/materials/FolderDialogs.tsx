import { useState, type ReactNode } from 'react'
import { ChevronRight, Folder, FolderOpen, HardDrive } from 'lucide-react'
import { cn } from '@/lib/cn'
import type { MaterialFolder } from '@/lib/teach-materials-queries'
import { Modal } from '@/components/teach/assignments/Modal'

/** New folder / Rename: one text field. */
export function NameDialog({ title, initial = '', action, onSubmit, onClose }: {
  title: string
  initial?: string
  action: string
  onSubmit: (name: string) => Promise<void>
  onClose: () => void
}) {
  const [name, setName] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async () => {
    const n = name.trim()
    if (!n) return
    setBusy(true)
    try {
      await onSubmit(n)
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.')
      setBusy(false)
    }
  }

  return (
    <Modal title={title} onClose={onClose}>
      <form className="flex flex-col gap-3 p-5" onSubmit={e => { e.preventDefault(); void submit() }}>
        <input
          autoFocus
          value={name}
          onChange={e => setName(e.target.value.slice(0, 80))}
          onFocus={e => e.currentTarget.select()}
          placeholder="Folder name"
          className="rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:border-purple-400"
        />
        {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2 text-sm text-gray-600 hover:bg-gray-100">Cancel</button>
          <button
            type="submit"
            disabled={busy || !name.trim()}
            className="rounded-xl bg-purple-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-purple-800 disabled:opacity-40"
          >
            {action}
          </button>
        </div>
      </form>
    </Modal>
  )
}

/** Move to…: pick a folder in a tree (Explorer-style). `exclude` = folders you can't pick. */
export function MoveDialog({ name, folders, current, exclude, onMove, onClose }: {
  name: string
  folders: MaterialFolder[]
  /** where it is now (null = root) */
  current: string | null
  exclude?: Set<string>
  onMove: (folderId: string | null) => Promise<void>
  onClose: () => void
}) {
  const [target, setTarget] = useState<string | null>(current)
  const [open, setOpen] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const toggle = (id: string) =>
    setOpen(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  const level = (parent: string | null, depth: number): ReactNode[] =>
    folders
      .filter(f => f.parent_id === parent && !exclude?.has(f.id))
      .flatMap(f => {
        const hasKids = folders.some(x => x.parent_id === f.id && !exclude?.has(x.id))
        const isOpen = open.has(f.id)
        return [
          <div
            key={f.id}
            style={{ paddingLeft: 8 + depth * 18 }}
            className={cn(
              'flex items-center gap-1 rounded-lg py-1 pr-2 text-sm transition',
              target === f.id ? 'bg-purple-100 text-purple-800' : 'text-gray-700 hover:bg-gray-50',
            )}
          >
            <button
              type="button"
              onClick={() => toggle(f.id)}
              className={cn('rounded p-0.5 text-gray-400 hover:bg-gray-200', !hasKids && 'invisible')}
            >
              <ChevronRight className={cn('h-3.5 w-3.5 transition', isOpen && 'rotate-90')} />
            </button>
            <button type="button" onClick={() => setTarget(f.id)} onDoubleClick={() => toggle(f.id)} className="flex min-w-0 flex-1 items-center gap-2 py-0.5 text-left">
              {isOpen
                ? <FolderOpen className="h-4 w-4 shrink-0 fill-amber-100 text-amber-500" />
                : <Folder className="h-4 w-4 shrink-0 fill-amber-100 text-amber-500" />}
              <span className="truncate">{f.name}</span>
            </button>
          </div>,
          ...(isOpen ? level(f.id, depth + 1) : []),
        ]
      })

  const move = async () => {
    setBusy(true)
    try {
      await onMove(target)
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not move.')
      setBusy(false)
    }
  }

  return (
    <Modal title={<>Move <span className="text-gray-500">“{name}”</span></>} onClose={onClose}>
      <div className="flex flex-col gap-3 p-5">
        <div className="max-h-80 overflow-y-auto rounded-xl border border-gray-100 p-1.5">
          <button
            type="button"
            onClick={() => setTarget(null)}
            className={cn(
              'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium transition',
              target === null ? 'bg-purple-100 text-purple-800' : 'text-gray-800 hover:bg-gray-50',
            )}
          >
            <HardDrive className="h-4 w-4 text-gray-500" /> My materials
          </button>
          {level(null, 0)}
        </div>
        {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2 text-sm text-gray-600 hover:bg-gray-100">Cancel</button>
          <button
            type="button"
            disabled={busy || target === current}
            onClick={() => void move()}
            className="rounded-xl bg-purple-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-purple-800 disabled:opacity-40"
          >
            Move here
          </button>
        </div>
      </div>
    </Modal>
  )
}
