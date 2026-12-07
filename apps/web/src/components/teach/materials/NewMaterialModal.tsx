import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, Loader2, PenLine, UploadCloud } from 'lucide-react'
import { cn } from '@/lib/cn'
import { fileProblem, fileTypeInfo, fileMime, formatBytes } from '@/lib/teach-materials-queries'
import { Modal } from '@/components/teach/assignments/Modal'

/** what the clipboard gives us: files, or plain text → a .txt file */
function filesFromClipboard(e: ClipboardEvent): File[] {
  const files = Array.from(e.clipboardData?.files ?? [])
  if (files.length) return files
  const text = e.clipboardData?.getData('text/plain')?.trim()
  if (text) return [new File([text], `Pasted text ${new Date().toLocaleString().replace(/[/:]/g, '-')}.txt`, { type: 'text/plain' })]
  return []
}

interface Item {
  key: string
  file: File
  state: 'uploading' | 'done' | 'error'
  error?: string
}

interface Props {
  /** "in Folder name" under the title, so you know where it lands */
  where: string
  /** uploads one file as a material; rejects with a readable message */
  upload: (f: File) => Promise<unknown>
  onCreateOwn: () => void
  onClose: () => void
  /** files dropped / pasted straight onto the library: start uploading them right away */
  initialFiles?: File[]
}

/**
 * New material: one big drop zone (drag files in, Ctrl+V, or browse) → one material per
 * file; or "Create your own" → the block editor. Uploads run one after another, so the
 * list fills in order and a big video doesn't race ten small PDFs.
 */
export function NewMaterialModal({ where, upload, onCreateOwn, onClose, initialFiles }: Props) {
  const [items, setItems] = useState<Item[]>([])
  const [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const queue = useRef<Promise<void>>(Promise.resolve())

  const add = useCallback((files: File[]) => {
    for (const file of files) {
      const key = crypto.randomUUID()
      const problem = fileProblem(file)
      setItems(list => [...list, { key, file, state: problem ? 'error' : 'uploading', error: problem ?? undefined }])
      if (problem) continue
      queue.current = queue.current.then(() =>
        upload(file)
          .then(() => setItems(list => list.map(x => (x.key === key ? { ...x, state: 'done' } : x))))
          .catch(e =>
            setItems(list =>
              list.map(x => (x.key === key ? { ...x, state: 'error', error: e instanceof Error ? e.message : 'Upload failed.' } : x)),
            ),
          ),
      )
    }
  }, [upload])

  // Ctrl+V anywhere while the dialog is open
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = filesFromClipboard(e)
      if (files.length) { e.preventDefault(); add(files) }
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [add])

  // once only — StrictMode runs effects twice, the ref survives that
  const started = useRef(false)
  useEffect(() => {
    if (started.current || !initialFiles?.length) return
    started.current = true
    queueMicrotask(() => add(initialFiles)) // after this render, not inside it
  }, [add, initialFiles])

  const busy = items.some(x => x.state === 'uploading')

  return (
    <Modal title={<>New material <span className="text-sm font-normal text-gray-400">· {where}</span></>} onClose={busy ? () => {} : onClose} wide>
      <div className="flex flex-col gap-4 p-5">
        <div className="grid gap-4 md:grid-cols-[1fr_220px]">
          <button
            type="button"
            onClick={() => input.current?.click()}
            onDragOver={e => { e.preventDefault(); setOver(true) }}
            onDragLeave={() => setOver(false)}
            onDrop={e => {
              e.preventDefault()
              setOver(false)
              add(Array.from(e.dataTransfer.files))
            }}
            className={cn(
              'flex min-h-72 flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition',
              over ? 'border-purple-500 bg-purple-50' : 'border-gray-200 bg-gray-50/60 hover:border-purple-300 hover:bg-purple-50/40',
            )}
          >
            <UploadCloud className={cn('h-12 w-12', over ? 'text-purple-600' : 'text-gray-300')} />
            <span className="text-lg font-semibold text-gray-800">Drop files here</span>
            <span className="text-sm text-gray-500">
              or press <kbd className="rounded-md border border-gray-200 bg-white px-1.5 py-0.5 text-xs font-semibold">Ctrl</kbd>{' '}
              + <kbd className="rounded-md border border-gray-200 bg-white px-1.5 py-0.5 text-xs font-semibold">V</kbd>, or{' '}
              <span className="font-semibold text-purple-700 underline-offset-2 hover:underline">browse</span>
            </span>
            <span className="text-xs text-gray-400">Video, PDF, Word, PowerPoint, Excel, text, images, audio · up to 50 MB each</span>
          </button>
          <input
            ref={input}
            type="file"
            multiple
            hidden
            onChange={e => { add(Array.from(e.target.files ?? [])); e.target.value = '' }}
          />

          <button
            type="button"
            disabled={busy}
            onClick={onCreateOwn}
            className="flex flex-col items-start justify-between gap-6 rounded-2xl bg-purple-700 p-5 text-left text-white transition hover:bg-purple-800 disabled:opacity-40"
          >
            <PenLine className="h-7 w-7" />
            <span>
              <span className="block text-base font-semibold">Create your own</span>
              <span className="mt-1 block text-sm text-purple-100">A lesson, exercise or video guide built from blocks, right here.</span>
            </span>
          </button>
        </div>

        {items.length > 0 && (
          <ul className="flex flex-col gap-1">
            {items.map(x => {
              const { Icon, color } = fileTypeInfo(fileMime(x.file), x.file.name)
              return (
                <li key={x.key} className="flex items-center gap-3 rounded-xl px-2 py-1.5">
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${color}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-gray-800">{x.file.name}</span>
                    <span className={cn('block text-xs', x.state === 'error' ? 'text-red-600' : 'text-gray-400')}>
                      {x.state === 'error' ? x.error : formatBytes(x.file.size)}
                    </span>
                  </span>
                  {x.state === 'uploading' && <Loader2 className="h-4 w-4 animate-spin text-purple-600" />}
                  {x.state === 'done' && <CheckCircle2 className="h-4 w-4 text-green-600" />}
                  {x.state === 'error' && <AlertCircle className="h-4 w-4 text-red-500" />}
                </li>
              )
            })}
          </ul>
        )}

        <div className="flex items-center justify-end gap-2">
          {busy && <span className="mr-auto text-xs text-gray-400">Uploading… keep this open.</span>}
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-xl bg-gray-100 px-4 py-2 text-sm font-semibold text-gray-700 transition hover:bg-gray-200 disabled:opacity-40"
          >
            {items.some(x => x.state === 'done') ? 'Done' : 'Cancel'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
