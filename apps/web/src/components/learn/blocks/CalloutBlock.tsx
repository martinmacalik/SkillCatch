import { asText } from '../content'
import { calloutTone } from './calloutTones'

export function CalloutBlock({ content }: { content: Record<string, unknown> }) {
  const t = calloutTone(content.tone)
  const text = asText(content.text)
  if (!text.trim()) return null

  return (
    <div className={`flex gap-3 rounded-2xl border px-4 py-3.5 ${t.box}`}>
      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${t.badge}`}>
        <t.Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 pt-0.5">
        <p className={`text-xs font-bold uppercase tracking-wide ${t.title}`}>{t.label}</p>
        <p className="mt-0.5 whitespace-pre-line text-sm leading-relaxed text-gray-800">{text}</p>
      </div>
    </div>
  )
}
