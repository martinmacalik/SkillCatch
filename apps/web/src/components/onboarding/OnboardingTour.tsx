import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { Sparkles, X } from 'lucide-react'
import { supabase } from '@/lib/supabaseClient'
import { useAuth } from '@/contexts/AuthProvider'
import { onAppEvent } from '@/lib/app-events'
import { TOUR_STEPS } from './tour-steps'

/*
 * First-login tour, Roblox-style: the screen dims, a "hole" lights up what to look at
 * (or click), and a card explains it. Steps and texts live in tour-steps.ts.
 *
 * Starts by itself while profiles.onboarding_completed_at is NULL; Finish / Skip set it.
 * Help → "Replay tour" sends the app event 'tour:start'.
 */

const doneKey = (uid: string) => `onboarding-done:${uid}`
const PAD = 6 // space between the element and the edge of the lit-up hole
const CARD_W = 360
const GAP = 16

interface Pos { step: number; sub: number }
interface Box { left: number; top: number; width: number; height: number }

/** first element with this data-tour that is actually on screen (Sidebar vs BottomNav…) */
function findTarget(name: string): Box | null {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)) {
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) return { left: r.left, top: r.top, width: r.width, height: r.height }
  }
  return null
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** below the hole, else above, else beside, else in the middle (e.g. over the whole page area) */
function placeCard(hole: Box | null, w: number, h: number, vw: number, vh: number) {
  const center = { left: (vw - w) / 2, top: (vh - h) / 2 }
  if (!hole) return center
  const left = clamp(hole.left + hole.width / 2 - w / 2, 12, vw - w - 12)
  const midTop = clamp(hole.top + hole.height / 2 - h / 2, 12, vh - h - 12)
  if (hole.top + hole.height + GAP + h < vh - 12) return { left, top: hole.top + hole.height + GAP }
  if (hole.top - GAP - h > 12) return { left, top: hole.top - GAP - h }
  if (hole.left + hole.width + GAP + w < vw - 12) return { left: hole.left + hole.width + GAP, top: midTop }
  if (hole.left - GAP - w > 12) return { left: hole.left - GAP - w, top: midTop }
  return center
}

export function OnboardingTour() {
  const { session } = useAuth()
  const uid = session?.user.id
  const navigate = useNavigate()
  const location = useLocation()
  const [pos, setPos] = useState<Pos | null>(null) // null = not running
  // the target's box, tagged with the substep it belongs to (no stale box for one frame)
  const [found, setFound] = useState<{ key: string; box: Box | null } | null>(null)
  const [cardH, setCardH] = useState(220)
  const [viewport, setViewport] = useState({ w: window.innerWidth, h: window.innerHeight })
  const cardRef = useRef<HTMLDivElement>(null)
  const navigatedFor = useRef('') // substep key we already switched the page for

  // ── start: by itself for new users, or on demand ──────────────────────
  useEffect(() => {
    if (!uid || localStorage.getItem(doneKey(uid))) return
    let alive = true
    let timer: ReturnType<typeof setTimeout> | undefined
    supabase
      .from('profiles')
      .select('onboarding_completed_at')
      .eq('id', uid)
      .single()
      .then(({ data, error }) => {
        // error = e.g. the migration isn't applied yet → don't pop up by itself
        if (!alive || error || !data) return
        if (data.onboarding_completed_at) { localStorage.setItem(doneKey(uid), '1'); return }
        timer = setTimeout(() => setPos({ step: 0, sub: 0 }), 700) // let the dashboard paint first
      })
    return () => { alive = false; clearTimeout(timer) }
  }, [uid])

  useEffect(() => onAppEvent('tour:start', () => setPos({ step: 0, sub: 0 })), [])

  const finish = useCallback(() => {
    setPos(null)
    navigatedFor.current = '' // a replay starts fresh
    if (!uid) return
    localStorage.setItem(doneKey(uid), '1')
    void supabase.from('profiles').update({ onboarding_completed_at: new Date().toISOString() }).eq('id', uid)
  }, [uid])

  const next = useCallback(() => {
    if (!pos) return
    if (pos.sub + 1 < TOUR_STEPS[pos.step].subs.length) setPos({ step: pos.step, sub: pos.sub + 1 })
    else if (pos.step + 1 < TOUR_STEPS.length) setPos({ step: pos.step + 1, sub: 0 })
    else finish()
  }, [pos, finish])

  const back = () => {
    if (!pos) return
    if (pos.sub > 0) setPos({ step: pos.step, sub: pos.sub - 1 })
    else if (pos.step > 0) setPos({ step: pos.step - 1, sub: TOUR_STEPS[pos.step - 1].subs.length - 1 })
  }

  const step = pos ? TOUR_STEPS[pos.step] : null
  const sub = pos && step ? step.subs[pos.sub] : null
  const key = pos ? `${pos.step}.${pos.sub}` : ''

  // Non-click substeps open their page by themselves — once per substep, and a sub-page counts
  // as being there: Learn redirects /dashboard/learn → /dashboard/learn/<skill>, and comparing
  // exactly made the tour send it back, forever (the page flickered between the two).
  useEffect(() => {
    if (!sub || sub.click || !sub.route || navigatedFor.current === key) return
    const p = location.pathname
    const there = sub.route === '/dashboard' ? p === '/dashboard' : p === sub.route || p.startsWith(`${sub.route}/`)
    navigatedFor.current = key
    if (!there) navigate(sub.route)
  }, [sub, key, location.pathname, navigate])

  // follow the target every frame: pages load, layouts shift, the window resizes
  useEffect(() => {
    if (!pos) return
    let raf = 0
    const tick = () => {
      const box = sub?.target ? findTarget(sub.target) : null
      setFound(prev =>
        prev && prev.key === key && sameBox(prev.box, box) ? prev : { key, box },
      )
      const h = cardRef.current?.offsetHeight
      if (h) setCardH(prev => (prev === h ? prev : h))
      setViewport(v => (v.w === window.innerWidth && v.h === window.innerHeight ? v : { w: window.innerWidth, h: window.innerHeight }))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [pos, sub, key])

  // click substeps: the real click on the highlighted element moves the tour on
  useEffect(() => {
    if (!sub?.click || !sub.target) return
    const sel = `[data-tour="${sub.target}"]`
    const onClick = (e: MouseEvent) => {
      if ((e.target as Element | null)?.closest(sel)) setTimeout(next, 50) // let the page change first
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [sub, next])

  // Escape = skip, → = next (not on click steps: there the click is the point)
  useEffect(() => {
    if (!pos) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish()
      if (e.key === 'ArrowRight' && !sub?.click) next()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [pos, sub, next, finish])

  if (!pos || !step || !sub) return null

  const located = found?.key === key
  const box = located ? found.box : null
  const hole = box ? { left: box.left - PAD, top: box.top - PAD, width: box.width + PAD * 2, height: box.height + PAD * 2 } : null
  // a click step whose target isn't on this screen (e.g. Rewards pill on a phone) → Next goes there
  const clickFallback = sub.click && located && !box
  const waitingForClick = sub.click && !!box
  const w = Math.min(CARD_W, viewport.w - 24)
  const card = placeCard(hole, w, cardH, viewport.w, viewport.h)
  const last = pos.step === TOUR_STEPS.length - 1
  const progress = (pos.step + (pos.sub + 1) / step.subs.length) / TOUR_STEPS.length

  return createPortal(
    // the wrapper lets clicks through (pointer-events-none); only the blockers and the card catch them
    <div className="pointer-events-none fixed inset-0 z-80" role="dialog" aria-modal="true" aria-label={sub.title ?? step.title}>
      {/* dim + hole: one rounded box with a huge shadow around it */}
      {hole ? (
        <div
          className="fixed rounded-2xl ring-2 ring-white/70 transition-all duration-300 ease-out"
          style={{ ...hole, boxShadow: '0 0 0 9999px rgba(17, 12, 46, 0.62)' }}
        />
      ) : (
        <div className="fixed inset-0 bg-[rgba(17,12,46,0.62)] transition-opacity" />
      )}

      {/* click blockers: everything except the hole on click steps, everything otherwise */}
      {waitingForClick && hole ? (
        <>
          <div className="pointer-events-auto fixed inset-x-0 top-0" style={{ height: hole.top }} />
          <div className="pointer-events-auto fixed inset-x-0 bottom-0" style={{ top: hole.top + hole.height }} />
          <div className="pointer-events-auto fixed left-0" style={{ top: hole.top, height: hole.height, width: hole.left }} />
          <div className="pointer-events-auto fixed right-0" style={{ top: hole.top, height: hole.height, left: hole.left + hole.width }} />
        </>
      ) : (
        <div className="pointer-events-auto fixed inset-0" />
      )}

      {/* the card */}
      <div
        ref={cardRef}
        key={key}
        className="pointer-events-auto fixed flex flex-col overflow-hidden rounded-2xl bg-white shadow-2xl transition-[left,top] duration-300 ease-out animate-in fade-in zoom-in-95"
        style={{ left: card.left, top: card.top, width: w }}
      >
        <div className="flex flex-col gap-2 p-5">
          <div className="flex items-start gap-2">
            <h2 className="min-w-0 flex-1 text-lg leading-snug font-bold text-gray-900">{sub.title ?? step.title}</h2>
            <button onClick={finish} title="Skip tour" className="-mt-1 -mr-2 rounded-full p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600">
              <X className="h-4 w-4" />
            </button>
          </div>
          {sub.soon && (
            <span className="flex w-fit items-center gap-1 rounded-full bg-fuchsia-50 px-2.5 py-0.5 text-xs font-semibold text-fuchsia-700">
              <Sparkles className="h-3 w-3" /> Coming soon
            </span>
          )}
          <p className="text-sm leading-relaxed text-gray-600">{sub.body}</p>

          <div className="mt-3 flex items-center gap-3">
            {/* the one progress bar: whole tour, substeps included */}
            <div className="h-1.5 min-w-12 flex-1 overflow-hidden rounded-full bg-gray-100" title={`Step ${pos.step + 1} of ${TOUR_STEPS.length}`}>
              <div className="h-full rounded-full bg-linear-to-r from-indigo-600 to-fuchsia-600 transition-all duration-300" style={{ width: `${progress * 100}%` }} />
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {pos.step === 0 && pos.sub === 0 ? (
                <button onClick={finish} className="rounded-xl px-3 py-2 text-sm font-medium text-gray-500 transition hover:bg-gray-100">
                  Skip
                </button>
              ) : (
                <button onClick={back} className="rounded-xl px-3 py-2 text-sm font-medium text-gray-500 transition hover:bg-gray-100">
                  Back
                </button>
              )}
              {waitingForClick ? (
                <span className="rounded-xl bg-purple-50 px-3 py-2 text-xs font-semibold text-purple-700">Click it</span>
              ) : (
                <button
                  onClick={() => {
                    if (clickFallback && sub.route) navigate(sub.route)
                    next()
                  }}
                  className="rounded-xl bg-purple-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-purple-800"
                >
                  {pos.step === 0 ? 'Let’s go' : last ? 'Finish' : 'Next'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}

function sameBox(a: Box | null, b: Box | null) {
  if (!a || !b) return a === b
  return Math.round(a.left) === Math.round(b.left) && Math.round(a.top) === Math.round(b.top)
    && Math.round(a.width) === Math.round(b.width) && Math.round(a.height) === Math.round(b.height)
}
