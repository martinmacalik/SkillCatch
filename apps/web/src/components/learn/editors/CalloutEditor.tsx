import { useState } from 'react'
import { cn } from '@/lib/cn'
import { CALLOUT_TONES, calloutTone } from '../blocks/calloutTones'
import { AutoTextarea } from './AutoTextarea'
import { str, type EditorProps } from './types'

export function CalloutEditor({ content, onChange, autoFocus }: EditorProps) {
  const t = calloutTone(content.tone)
  const [text, setText] = useState(() => str(content.text))

  return (
    <div className="flex flex-col gap-2">
      {/* same card as CalloutBlock, with a textarea in place of the text */}
      <div className={cn('flex gap-3 rounded-2xl border px-4 py-3.5', t.box)}>
        <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-lg', t.badge)}>
          <t.Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1 pt-0.5">
          <p className={cn('text-xs font-bold uppercase tracking-wide', t.title)}>{t.label}</p>
          <AutoTextarea
            autoFocus={autoFocus}
            value={text}
            onChange={e => setText(e.target.value.slice(0, 1000))}
            onBlur={() => { if (text !== content.text) onChange({ ...content, text }) }}
            placeholder="Tip, warning or note…"
            className="mt-0.5 w-full bg-transparent text-sm leading-relaxed text-gray-800 outline-none placeholder:text-gray-400"
          />
        </div>
      </div>
      <div className="flex gap-1">
        {CALLOUT_TONES.map(x => (
          <button
            key={x.tone}
            type="button"
            onClick={() => onChange({ ...content, text, tone: x.tone })}
            className={cn(
              'flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-medium transition',
              x.tone === t.tone ? x.badge : 'text-gray-400 hover:bg-gray-100 hover:text-gray-700',
            )}
          >
            <x.Icon className="h-3 w-3" /> {x.label}
          </button>
        ))}
      </div>
    </div>
  )
}
