import { useEffect, useState, type ReactNode } from 'react'
import { Download, ExternalLink } from 'lucide-react'
import { fileTypeInfo, formatBytes, signedMaterialUrl, type Material } from '@/lib/teach-materials-queries'

type FileMaterial = Pick<Material, 'file_path' | 'file_name' | 'file_mime' | 'file_size'>

const TEXT_PREVIEW_MAX = 300_000

/**
 * Shows an uploaded material in the page where the browser can (video, audio, image,
 * PDF, plain text); anything else (docx, pptx…) gets a card with Open / Download.
 * Private bucket → signed URLs, valid 1 h.
 */
export function FilePreview({ m }: { m: FileMaterial }) {
  // undefined = loading, null = can't read
  const [url, setUrl] = useState<string | null | undefined>(undefined)
  const [text, setText] = useState<string | null>(null)
  const mime = m.file_mime ?? ''
  const isText = /^text\/(plain|markdown|csv)$/.test(mime)

  useEffect(() => {
    if (!m.file_path) return
    let alive = true
    signedMaterialUrl(m.file_path).then(u => { if (alive) setUrl(u) })
    return () => { alive = false }
  }, [m.file_path])

  useEffect(() => {
    if (!url || !isText || (m.file_size ?? 0) > TEXT_PREVIEW_MAX) return
    let alive = true
    fetch(url)
      .then(r => (r.ok ? r.text() : Promise.reject()))
      .then(t => { if (alive) setText(t) })
      .catch(() => {})
    return () => { alive = false }
  }, [url, isText, m.file_size])

  const download = async () => {
    if (!m.file_path) return
    const u = await signedMaterialUrl(m.file_path, m.file_name ?? 'file')
    if (u) window.location.assign(u)
  }

  if (m.file_path && url === undefined) return <p className="py-10 text-center text-sm text-gray-400">Loading…</p>
  if (!url) return <p className="py-10 text-center text-sm text-gray-500">This file is no longer available.</p>

  const { Icon, color, label } = fileTypeInfo(m.file_mime, m.file_name)
  const bar = (
    <div className="flex items-center gap-3 rounded-xl border border-gray-100 px-3 py-2.5">
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${color}`}>
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-gray-900">{m.file_name}</span>
        <span className="block text-xs text-gray-400">{[label, formatBytes(m.file_size)].filter(Boolean).join(' · ')}</span>
      </span>
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-gray-600 transition hover:bg-gray-100"
      >
        <ExternalLink className="h-3.5 w-3.5" /> Open
      </a>
      <button
        type="button"
        onClick={() => void download()}
        className="flex items-center gap-1.5 rounded-lg bg-purple-700 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-purple-800"
      >
        <Download className="h-3.5 w-3.5" /> Download
      </button>
    </div>
  )

  let body: ReactNode = null
  if (mime.startsWith('video/')) {
    body = <video src={url} controls playsInline className="max-h-[65vh] w-full rounded-xl bg-black" />
  } else if (mime.startsWith('audio/')) {
    body = <audio src={url} controls className="w-full" />
  } else if (mime.startsWith('image/')) {
    body = <img src={url} alt={m.file_name ?? ''} className="mx-auto max-h-[65vh] rounded-xl object-contain" />
  } else if (mime === 'application/pdf') {
    body = <iframe src={url} title={m.file_name ?? 'PDF'} className="h-[65vh] w-full rounded-xl border border-gray-100" />
  } else if (isText && text !== null) {
    body = (
      <pre className="max-h-[65vh] overflow-auto rounded-xl bg-gray-50 p-4 text-sm whitespace-pre-wrap text-gray-800">{text}</pre>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {body}
      {bar}
      {!body && !isText && (
        <p className="text-center text-xs text-gray-400">This file type can’t be shown here. Open or download it.</p>
      )}
    </div>
  )
}
