import { AlertTriangle, Info, Lightbulb } from 'lucide-react'

// Callout look, shared by CalloutBlock (view) and CalloutEditor (edit).
// Light tinted card, like the other cards in the app.
export const CALLOUT_TONES = [
  {
    tone: 'tip',
    label: 'Tip',
    Icon: Lightbulb,
    box: 'border-amber-200 bg-amber-50',
    badge: 'bg-amber-100 text-amber-700',
    title: 'text-amber-800',
  },
  {
    tone: 'warning',
    label: 'Warning',
    Icon: AlertTriangle,
    box: 'border-rose-200 bg-rose-50',
    badge: 'bg-rose-100 text-rose-700',
    title: 'text-rose-800',
  },
  {
    tone: 'note',
    label: 'Note',
    Icon: Info,
    box: 'border-purple-200 bg-purple-50',
    badge: 'bg-purple-100 text-purple-700',
    title: 'text-purple-800',
  },
] as const

export type CalloutTone = (typeof CALLOUT_TONES)[number]

export function calloutTone(tone: unknown): CalloutTone {
  return CALLOUT_TONES.find(t => t.tone === tone) ?? CALLOUT_TONES[2]
}
