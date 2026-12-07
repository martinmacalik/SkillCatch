import { useCallback, useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react'
import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderInput,
  FolderPlus,
  LayoutGrid,
  Library,
  List,
  MoreVertical,
  Pencil,
  Plus,
  Share2,
  Trash2,
  UploadCloud,
} from 'lucide-react'
import { cn } from '@/lib/cn'
import { fetchClassesOverview, type ClassOverview } from '@/lib/teach-assignments-queries'
import {
  createFolder,
  createMaterial,
  deleteFolder,
  deleteMaterial,
  fetchMyFolders,
  fetchMyLibrary,
  folderPath,
  folderSubtree,
  formatBytes,
  materialIcon,
  moveFolder,
  moveMaterial,
  renameFolder,
  signedMaterialUrls,
  uploadMaterialFile,
  type Material,
  type MaterialFolder,
} from '@/lib/teach-materials-queries'
import { MaterialEditorModal } from '@/components/teach/materials/MaterialEditorModal'
import { ShareMaterialModal } from '@/components/teach/materials/ShareMaterialModal'
import { NewMaterialModal } from '@/components/teach/materials/NewMaterialModal'
import { MoveDialog, NameDialog } from '@/components/teach/materials/FolderDialogs'

// drag a tile onto a folder (or the breadcrumb) to move it
const DRAG_MATERIAL = 'application/x-skillcatch-material'
const DRAG_FOLDER = 'application/x-skillcatch-folder'

type Moving = { kind: 'material'; m: Material } | { kind: 'folder'; f: MaterialFolder }
type Naming = { mode: 'new' } | { mode: 'rename'; f: MaterialFolder }

/**
 * The teacher's library, Drive-style: folders on top, files as tiles below.
 * New material = drop / paste any file (one material per file) or build one from blocks.
 * Files dragged onto the section, or pasted with Ctrl+V on the page, upload into the open folder.
 */
export function MaterialsSection({ userId }: { userId: string }) {
  const [items, setItems] = useState<Material[] | null>(null)
  const [folders, setFolders] = useState<MaterialFolder[]>([])
  const [classes, setClasses] = useState<ClassOverview[]>([])
  const [filter, setFilter] = useState<string | 'all'>('all')
  const [folderId, setFolderId] = useState<string | null>(null)
  const [view, setView] = useState<'grid' | 'list'>(() => (localStorage.getItem('materials-view') === 'list' ? 'list' : 'grid'))
  const [showFolders, setShowFolders] = useState(true)
  const [showFiles, setShowFiles] = useState(true)
  const [editing, setEditing] = useState<Material | null>(null)
  const [sharing, setSharing] = useState<Material | null>(null)
  const [adding, setAdding] = useState<{ files?: File[] } | null>(null)
  const [naming, setNaming] = useState<Naming | null>(null)
  const [moving, setMoving] = useState<Moving | null>(null)
  const [dropTarget, setDropTarget] = useState<string | null>(null) // folder id, 'root', or 'section'
  const [thumbs, setThumbs] = useState<Map<string, string>>(new Map())
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    Promise.all([fetchMyLibrary(userId), fetchMyFolders(), fetchClassesOverview()])
      .then(([lib, fol, cls]) => { if (alive) { setItems(lib); setFolders(fol); setClasses(cls) } })
      .catch(e => { if (alive) setError(e instanceof Error ? e.message : 'Could not load materials.') })
    return () => { alive = false }
  }, [userId])

  useEffect(() => { localStorage.setItem('materials-view', view) }, [view])

  // the open folder was deleted → back to the library root
  useEffect(() => {
    if (folderId && !folders.some(f => f.id === folderId)) setFolderId(null)
  }, [folders, folderId])

  const skillTag = filter === 'all' ? null : filter
  const crumbs = folderPath(folders, folderId)
  const here = crumbs.length ? crumbs[crumbs.length - 1].name : 'My materials'

  const upload = useCallback(
    async (f: File) => {
      const m = await uploadMaterialFile(userId, f, folderId, skillTag)
      setItems(list => [m, ...(list ?? [])])
    },
    [userId, folderId, skillTag],
  )

  const createOwn = async () => {
    setAdding(null)
    try {
      const m = await createMaterial(userId, 'Untitled material', 'lesson', skillTag, folderId)
      setItems(list => [m, ...(list ?? [])])
      setEditing(m)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create the material.')
    }
  }

  // newest change first, like the database order
  const replace = (m: Material) => setItems(list => [m, ...(list ?? []).filter(x => x.id !== m.id)])

  // Ctrl+V with files on the page (not while typing, not under a dialog) → upload here
  const anyDialog = !!(editing || sharing || adding || naming || moving)
  useEffect(() => {
    if (anyDialog) return
    const onPaste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.closest('input, textarea, [contenteditable="true"]'))) return
      const files = Array.from(e.clipboardData?.files ?? [])
      if (!files.length) return
      e.preventDefault()
      setAdding({ files })
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [anyDialog])

  // ── what's in the open folder ──────────────────────────────────────────
  const tagged = new Set((items ?? []).map(m => m.skill_node_id).filter(Boolean))
  const chips = classes.filter(c => tagged.has(c.skill_node_id))
  const subFolders = folders.filter(f => f.parent_id === folderId)
  const shown = (items ?? []).filter(m => (m.folder_id ?? null) === folderId && (filter === 'all' || m.skill_node_id === filter))
  const skillName = (id: string | null) => classes.find(c => c.skill_node_id === id)?.skill_name

  // thumbnails for images + videos in view (signed URLs, one batch)
  const thumbKey = shown
    .filter(m => m.file_path && /^(image|video)\//.test(m.file_mime ?? ''))
    .map(m => m.file_path!)
    .join('|')
  useEffect(() => {
    if (!thumbKey) return
    let alive = true
    signedMaterialUrls(thumbKey.split('|')).then(map => {
      if (alive) setThumbs(prev => new Map([...prev, ...map]))
    })
    return () => { alive = false }
  }, [thumbKey])

  // ── moving + deleting ─────────────────────────────────────────────────
  const doMoveMaterial = async (id: string, to: string | null) => {
    const m = items?.find(x => x.id === id)
    if (!m || (m.folder_id ?? null) === to) return
    await moveMaterial(id, to)
    replace({ ...m, folder_id: to, updated_at: new Date().toISOString() })
  }

  const doMoveFolder = async (id: string, to: string | null) => {
    if (id === to || (to && folderSubtree(folders, id).has(to))) return
    await moveFolder(id, to)
    setFolders(list => list.map(f => (f.id === id ? { ...f, parent_id: to } : f)))
  }

  const removeMaterial = async (m: Material) => {
    if (!confirm(`Delete “${m.title}”? Students lose access, and assignments that attach it show it as unavailable.`)) return
    try {
      await deleteMaterial(m.id, m.file_path)
      setItems(list => (list ?? []).filter(x => x.id !== m.id))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete.')
    }
  }

  const removeFolder = async (f: MaterialFolder) => {
    const tree = folderSubtree(folders, f.id)
    const count = (items ?? []).filter(m => m.folder_id && tree.has(m.folder_id)).length
    const what = count ? ` and the ${count} ${count === 1 ? 'material' : 'materials'} inside` : ''
    if (!confirm(`Delete folder “${f.name}”${what}? Students lose access to them.`)) return
    try {
      await deleteFolder(f.id)
      setFolders(list => list.filter(x => !tree.has(x.id)))
      setItems(list => (list ?? []).filter(m => !(m.folder_id && tree.has(m.folder_id))))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete the folder.')
    }
  }

  // ── drag & drop ───────────────────────────────────────────────────────
  const isInternal = (e: DragEvent) => e.dataTransfer.types.includes(DRAG_MATERIAL) || e.dataTransfer.types.includes(DRAG_FOLDER)

  /** props for anything you can drop a tile onto (folder card, breadcrumb) */
  const dropInto = (target: string | null) => ({
    onDragOver: (e: DragEvent) => {
      if (!isInternal(e)) return
      e.preventDefault()
      e.stopPropagation()
      setDropTarget(target ?? 'root')
    },
    onDragLeave: () => setDropTarget(null),
    onDrop: (e: DragEvent) => {
      if (!isInternal(e)) return
      e.preventDefault()
      e.stopPropagation()
      setDropTarget(null)
      const mid = e.dataTransfer.getData(DRAG_MATERIAL)
      const fid = e.dataTransfer.getData(DRAG_FOLDER)
      const run = mid ? doMoveMaterial(mid, target) : fid ? doMoveFolder(fid, target) : null
      run?.catch(err => setError(err instanceof Error ? err.message : 'Could not move.'))
    },
  })

  const sectionDrop = {
    onDragOver: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes('Files')) return
      e.preventDefault()
      setDropTarget('section')
    },
    onDragLeave: (e: DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropTarget(null)
    },
    onDrop: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes('Files')) return
      e.preventDefault()
      setDropTarget(null)
      const files = Array.from(e.dataTransfer.files)
      if (files.length) setAdding({ files })
    },
  }

  return (
    <section className="relative rounded-2xl bg-white p-5 sm:p-6" {...sectionDrop}>
      {dropTarget === 'section' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-purple-500 bg-purple-50/90">
          <UploadCloud className="h-10 w-10 text-purple-600" />
          <p className="text-sm font-semibold text-purple-800">Drop to upload to “{here}”</p>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-gray-900">Materials</h3>
          <p className="mt-0.5 text-sm text-gray-500">Drop in any file or write your own, then share it with a class or attach it to assignments.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-full border border-gray-200 p-0.5">
            {(['list', 'grid'] as const).map(v => {
              const Icon = v === 'list' ? List : LayoutGrid
              return (
                <button
                  key={v}
                  onClick={() => setView(v)}
                  title={v === 'list' ? 'List' : 'Grid'}
                  className={cn('rounded-full px-2.5 py-1 transition', view === v ? 'bg-purple-100 text-purple-800' : 'text-gray-500 hover:bg-gray-100')}
                >
                  <Icon className="h-4 w-4" />
                </button>
              )
            })}
          </div>
          <button
            type="button"
            onClick={() => setNaming({ mode: 'new' })}
            className="flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-gray-100 px-3 py-2 text-sm font-semibold text-gray-700 transition hover:bg-gray-200"
          >
            <FolderPlus className="h-4 w-4" /> New folder
          </button>
          <button
            type="button"
            onClick={() => setAdding({})}
            className="flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-purple-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-purple-800"
          >
            <Plus className="h-4 w-4" /> New material
          </button>
        </div>
      </div>

      {/* breadcrumb — every step is a drop target too */}
      <nav className="mt-4 flex flex-wrap items-center gap-0.5 text-sm">
        {[{ id: null as string | null, name: 'My materials' }, ...crumbs.map(c => ({ id: c.id as string | null, name: c.name }))].map((c, i, all) => (
          <span key={c.id ?? 'root'} className="flex items-center gap-0.5">
            {i > 0 && <ChevronRight className="h-4 w-4 text-gray-300" />}
            <button
              onClick={() => setFolderId(c.id)}
              {...dropInto(c.id)}
              className={cn(
                'rounded-lg px-2 py-1 transition',
                i === all.length - 1 ? 'font-semibold text-gray-900' : 'text-gray-500 hover:bg-gray-100',
                dropTarget === (c.id ?? 'root') && 'bg-purple-100 text-purple-800',
              )}
            >
              {c.name}
            </button>
          </span>
        ))}
      </nav>

      {chips.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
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
      ) : (
        <>
          {/* ── folders ── */}
          {subFolders.length > 0 && (
            <div className="mt-5">
              <SectionToggle open={showFolders} onToggle={() => setShowFolders(o => !o)}>Folders</SectionToggle>
              {showFolders && (
                <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                  {subFolders.map(f => (
                    <div
                      key={f.id}
                      role="button"
                      tabIndex={0}
                      draggable
                      onDragStart={e => { e.dataTransfer.setData(DRAG_FOLDER, f.id); e.dataTransfer.effectAllowed = 'move' }}
                      onClick={() => setFolderId(f.id)}
                      onKeyDown={e => { if (e.key === 'Enter') setFolderId(f.id) }}
                      {...dropInto(f.id)}
                      className={cn(
                        'group flex cursor-pointer items-center gap-3 rounded-2xl bg-gray-100 py-3 pr-2 pl-4 transition hover:bg-gray-200/70',
                        dropTarget === f.id && 'bg-purple-100 ring-2 ring-purple-400',
                      )}
                    >
                      <Folder className="h-5 w-5 shrink-0 fill-gray-700 text-gray-700" />
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-gray-900">{f.name}</span>
                      <KebabMenu
                        items={[
                          { label: 'Rename', Icon: Pencil, run: () => setNaming({ mode: 'rename', f }) },
                          { label: 'Move to…', Icon: FolderInput, run: () => setMoving({ kind: 'folder', f }) },
                          { label: 'Delete', Icon: Trash2, danger: true, run: () => void removeFolder(f) },
                        ]}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── files ── */}
          <div className="mt-5">
            {subFolders.length > 0 && (
              <SectionToggle open={showFiles} onToggle={() => setShowFiles(o => !o)}>Files</SectionToggle>
            )}
            {showFiles && (shown.length === 0 ? (
              <button
                type="button"
                onClick={() => setAdding({})}
                className="mt-2 flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-gray-200 px-6 py-10 text-center transition hover:border-purple-300 hover:bg-purple-50/40"
              >
                {items.length === 0 ? <Library className="h-7 w-7 text-gray-300" /> : <UploadCloud className="h-7 w-7 text-gray-300" />}
                <span className="max-w-sm text-sm text-gray-500">
                  {filter !== 'all'
                    ? 'Nothing tagged with this skill here.'
                    : items.length === 0
                      ? 'No materials yet. Drop a file here, paste it with Ctrl+V, or create your own lesson.'
                      : 'This folder is empty. Drop files here or press Ctrl+V.'}
                </span>
              </button>
            ) : view === 'grid' ? (
              <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {shown.map(m => (
                  <MaterialTile
                    key={m.id}
                    m={m}
                    thumb={m.file_path ? thumbs.get(m.file_path) : undefined}
                    skill={skillName(m.skill_node_id)}
                    onOpen={() => setEditing(m)}
                    menu={menuFor(m)}
                  />
                ))}
              </div>
            ) : (
              <ul className="mt-2 flex flex-col divide-y divide-gray-100">
                {shown.map(m => {
                  const { Icon, color, label } = materialIcon(m)
                  return (
                    <li
                      key={m.id}
                      draggable
                      onDragStart={e => { e.dataTransfer.setData(DRAG_MATERIAL, m.id); e.dataTransfer.effectAllowed = 'move' }}
                      className="flex items-center gap-1 transition hover:bg-gray-50"
                    >
                      <button onClick={() => setEditing(m)} className="flex min-w-0 flex-1 items-center gap-3 py-3 text-left">
                        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${color}`} title={label}>
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-gray-900">{m.title}</span>
                          <span className="block text-xs text-gray-400">{metaLine(m, skillName(m.skill_node_id))}</span>
                        </span>
                        <span className="shrink-0 text-xs text-gray-400">{new Date(m.updated_at).toLocaleDateString()}</span>
                      </button>
                      <KebabMenu items={menuFor(m)} />
                    </li>
                  )
                })}
              </ul>
            ))}
          </div>
        </>
      )}

      {adding && (
        <NewMaterialModal
          where={`in ${here}`}
          upload={upload}
          initialFiles={adding.files}
          onCreateOwn={() => void createOwn()}
          onClose={() => setAdding(null)}
        />
      )}
      {naming && (
        <NameDialog
          title={naming.mode === 'new' ? 'New folder' : 'Rename folder'}
          initial={naming.mode === 'new' ? 'Untitled folder' : naming.f.name}
          action={naming.mode === 'new' ? 'Create' : 'Rename'}
          onClose={() => setNaming(null)}
          onSubmit={async name => {
            if (naming.mode === 'new') {
              const f = await createFolder(userId, name, folderId)
              setFolders(list => [...list, f].sort((a, b) => a.name.localeCompare(b.name)))
            } else {
              await renameFolder(naming.f.id, name)
              setFolders(list => list.map(x => (x.id === naming.f.id ? { ...x, name } : x)).sort((a, b) => a.name.localeCompare(b.name)))
            }
          }}
        />
      )}
      {moving && (
        <MoveDialog
          name={moving.kind === 'material' ? moving.m.title : moving.f.name}
          folders={folders}
          current={moving.kind === 'material' ? moving.m.folder_id : moving.f.parent_id}
          exclude={moving.kind === 'folder' ? folderSubtree(folders, moving.f.id) : undefined}
          onClose={() => setMoving(null)}
          onMove={to => (moving.kind === 'material' ? doMoveMaterial(moving.m.id, to) : doMoveFolder(moving.f.id, to))}
        />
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

  function menuFor(m: Material): MenuItem[] {
    return [
      { label: 'Open', Icon: Pencil, run: () => setEditing(m) },
      { label: 'Share…', Icon: Share2, run: () => setSharing(m) },
      { label: 'Move to…', Icon: FolderInput, run: () => setMoving({ kind: 'material', m }) },
      { label: 'Delete', Icon: Trash2, danger: true, run: () => void removeMaterial(m) },
    ]
  }
}

function metaLine(m: Material, skill: string | undefined) {
  const { label } = materialIcon(m)
  const size = m.kind === 'file' ? formatBytes(m.file_size) : `${m.blocks.length} ${m.blocks.length === 1 ? 'block' : 'blocks'}`
  return [label, skill, size].filter(Boolean).join(' · ')
}

function SectionToggle({ open, onToggle, children }: { open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <button onClick={onToggle} className="flex items-center gap-1.5 rounded-lg py-1 pr-2 text-sm font-medium text-gray-800 hover:bg-gray-50">
      <ChevronDown className={cn('h-4 w-4 transition', !open && '-rotate-90')} /> {children}
    </button>
  )
}

/** Drive-style tile: name row on top, a preview in the middle, date at the bottom. */
function MaterialTile({ m, thumb, skill, onOpen, menu }: {
  m: Material
  thumb?: string
  skill?: string
  onOpen: () => void
  menu: MenuItem[]
}) {
  const { Icon, color } = materialIcon(m)
  const mime = m.file_mime ?? ''
  return (
    <div
      role="button"
      tabIndex={0}
      draggable
      onDragStart={e => { e.dataTransfer.setData(DRAG_MATERIAL, m.id); e.dataTransfer.effectAllowed = 'move' }}
      onClick={onOpen}
      onKeyDown={e => { if (e.key === 'Enter') onOpen() }}
      className="group flex cursor-pointer flex-col rounded-2xl bg-gray-100 p-2 transition hover:bg-gray-200/70"
    >
      <div className="flex items-center gap-2 py-1 pl-1.5">
        <Icon className={`h-4 w-4 shrink-0 ${color.split(' ')[0]}`} />
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-gray-900" title={m.title}>{m.title}</span>
        <KebabMenu items={menu} />
      </div>
      <div className="mt-1 flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl bg-white">
        {thumb && mime.startsWith('image/') ? (
          <img src={thumb} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : thumb && mime.startsWith('video/') ? (
          <video src={`${thumb}#t=0.5`} preload="metadata" muted playsInline className="h-full w-full bg-black object-cover" />
        ) : (
          <span className={`flex h-14 w-14 items-center justify-center rounded-2xl ${color}`}>
            <Icon className="h-7 w-7" />
          </span>
        )}
      </div>
      <p className="truncate px-1.5 pt-2 pb-0.5 text-xs text-gray-500">
        {[new Date(m.updated_at).toLocaleDateString(), skill].filter(Boolean).join(' · ')}
      </p>
    </div>
  )
}

interface MenuItem {
  label: string
  Icon: typeof Pencil
  run: () => void
  danger?: boolean
}

/** ⋮ button + small menu; clicks inside don't open the tile / folder underneath. */
function KebabMenu({ items }: { items: MenuItem[] }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  return (
    <div ref={ref} className="relative" onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="rounded-full p-1.5 text-gray-500 transition hover:bg-gray-300/60"
        title="More"
      >
        <MoreVertical className="h-4 w-4" />
      </button>
      {open && (
        <div className="absolute top-full right-0 z-30 mt-1 w-44 rounded-xl border border-gray-100 bg-white p-1 shadow-xl">
          {items.map(it => (
            <button
              key={it.label}
              type="button"
              onClick={() => { setOpen(false); it.run() }}
              className={cn(
                'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm transition',
                it.danger ? 'text-red-600 hover:bg-red-50' : 'text-gray-700 hover:bg-gray-50',
              )}
            >
              <it.Icon className="h-4 w-4" /> {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
