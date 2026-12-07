import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Plus, Heading, Type, Lightbulb, ListChecks, Layers, Link2 } from 'lucide-react'
import type { BlockType } from '@/lib/learn-queries'
import { rewardRule } from '@/lib/rewards'
import { RewardBadges } from '@/components/rewards/RewardHint'
import { BLOCK_INFO } from './blockInfo'

const BLOCK_OPTIONS: { type: BlockType; label: string; description: string; Icon: typeof Plus }[] = [
  { type: 'heading',       label: 'Heading',     description: 'Section title — appears in the navigation', Icon: Heading },
  { type: 'text',          label: 'Text',        description: 'A paragraph of body copy',                   Icon: Type },
  { type: 'callout',       label: 'Callout',     description: 'Highlighted tip, warning, or note',          Icon: Lightbulb },
  { type: 'resource_list', label: 'Resources',   description: 'List of external links',                     Icon: Link2 },
  { type: 'flashcards',    label: 'Flashcards',  description: 'Front/back cards for memorization',          Icon: Layers },
  { type: 'checklist',     label: 'Checklist',   description: 'Steps to complete',                          Icon: ListChecks },
]

const MENU_WIDTH = 320   // w-80
const MENU_HEIGHT = 360  // 6 options + padding, used to decide up vs. down
const GAP = 8            // space between the button and the menu
const EDGE = 8           // keep this far from the window edges

type MenuPos = { left: number; top?: number; bottom?: number; maxHeight: number; up: boolean }

// showRewards: XP / SkillCoins for adding Learn content; off for Teach materials (no rewards there)
export function AddBlockMenu({ onAdd, showRewards = true }: { onAdd: (type: BlockType) => void; showRewards?: boolean }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<MenuPos | null>(null)

  // The menu lives in a portal with position: fixed, so a scrolling parent (the Teach
  // material modal) can't clip it. Placed below the button, or above when there's more
  // room there; re-placed on scroll / resize while open.
  useLayoutEffect(() => {
    if (!open) return
    const place = () => {
      const btn = ref.current?.getBoundingClientRect()
      if (!btn) return
      const below = window.innerHeight - btn.bottom - GAP
      const above = btn.top - GAP
      const up = below < MENU_HEIGHT && above > below
      const left = Math.min(Math.max(btn.left + btn.width / 2 - MENU_WIDTH / 2, EDGE), window.innerWidth - MENU_WIDTH - EDGE)
      setPos(up
        ? { left, bottom: window.innerHeight - btn.top + GAP, maxHeight: above - EDGE, up }
        : { left, top: btn.bottom + GAP, maxHeight: below - EDGE, up })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true) // capture: any scrolling parent
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open])

  // Click outside (the button or the portalled menu) closes it.
  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => {
      const t = e.target as Node
      if (!ref.current?.contains(t) && !menuRef.current?.contains(t)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(v => !v)}
        className={`group flex h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed transition ${
          open
            ? 'border-black bg-gray-50 text-black'
            : 'border-gray-300 text-gray-400 hover:border-black hover:text-black'
        }`}
      >
        <Plus className={`h-5 w-5 transition-transform duration-200 ${open ? 'rotate-45' : 'group-hover:rotate-90'}`} />
        <span className="text-sm font-medium">Add block</span>
      </button>

      {/* Dropdown — fades + scales from the side of the button it opens on. */}
      {open && pos && createPortal(
      <div
        ref={menuRef}
        style={{ left: pos.left, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxHeight, width: MENU_WIDTH }}
        className={`fixed z-70 animate-in fade-in zoom-in-95 overflow-y-auto rounded-2xl border border-gray-200 bg-white p-1.5 shadow-xl duration-150 ${
          pos.up ? 'origin-bottom' : 'origin-top'
        }`}
      >
        {BLOCK_OPTIONS.map(opt => (
          <button
            key={opt.type}
            onClick={() => { onAdd(opt.type); setOpen(false) }}
            className="flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-gray-50"
          >
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-700">
              <opt.Icon className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-black">{opt.label}</p>
              <p className="truncate text-xs text-gray-400">{opt.description}</p>
            </div>
            {showRewards && (
              <RewardBadges
                xp={rewardRule('add_content').xp}
                coins={BLOCK_INFO.find(b => b.type === opt.type)?.coins}
                className="mt-1"
              />
            )}
          </button>
        ))}
      </div>,
      document.body,
      )}
    </div>
  )
}
