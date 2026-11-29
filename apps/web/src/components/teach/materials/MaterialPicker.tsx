import { useEffect, useMemo, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { kindInfo, type Material } from '@/lib/teach-materials-queries'

/** Small dropdown: search your library and pick one material. */
export function MaterialPicker({ materials, onPick, onClose, align = 'right' }: {
  materials: Material[]
  onPick: (m: Material) => void
  onClose: () => void
  align?: 'left' | 'right'
}) {
  const [q, setQ] = useState('')
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) onClose() }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [onClose])

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase()
    return materials.filter(m => !t || m.title.toLowerCase().includes(t))
  }, [materials, q])

  return (
    <div
      ref={ref}
      className={`absolute top-full z-40 mt-1 flex w-72 flex-col gap-1 rounded-2xl border border-gray-100 bg-white p-2 shadow-xl ${align === 'right' ? 'right-0' : 'left-0'}`}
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
      <div className="max-h-60 overflow-y-auto">
        {shown.length === 0 ? (
          <p className="px-3 py-4 text-center text-xs text-gray-400">
            {materials.length === 0 ? 'Your library is empty. Create materials on the Teach page.' : 'No material matches.'}
          </p>
        ) : (
          shown.map(m => {
            const { Icon } = kindInfo(m.kind)
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onPick(m)}
                className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-sm text-gray-700 transition hover:bg-gray-50"
              >
                <Icon className="h-4 w-4 shrink-0 text-purple-600" />
                <span className="min-w-0 flex-1 truncate">{m.title}</span>
              </button>
            )
          })
        )}
      </div>
    </div>
  )
}
