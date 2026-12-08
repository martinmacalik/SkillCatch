import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchSkillPeers, type PeerStatus, type SkillPeer } from '@/lib/learn-queries'
import { personName } from '@/lib/teacher-students-queries'

const STATUS: Record<PeerStatus, { label: string; cls: string }> = {
  learning:  { label: 'Learning',  cls: 'bg-purple-50 text-purple-700' },
  watchlist: { label: 'Watchlist', cls: 'bg-sky-50 text-sky-700' },
  dormant:   { label: 'Dormant',   cls: 'bg-gray-100 text-gray-500' },
}

const COLLAPSED = 5

/**
 * Learn sidebar: other people who have this skill in watchlist / learning / dormant.
 * Learning first, then watchlist, then dormant (ordered by the RPC).
 * Mount with key={skillNodeId} so switching skills starts from a clean state.
 */
export function SkillPeersWidget({ skillNodeId }: { skillNodeId: string }) {
  const [peers, setPeers] = useState<SkillPeer[] | null>(null)
  const [error, setError] = useState(false)
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    let alive = true
    fetchSkillPeers(skillNodeId)
      .then(p => { if (alive) { setPeers(p); setError(false) } })
      .catch(() => { if (alive) setError(true) })
    return () => { alive = false }
  }, [skillNodeId])

  const total = peers?.[0]?.total_count ?? 0
  const shown = peers ? (expanded ? peers : peers.slice(0, COLLAPSED)) : []

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-base font-bold text-black">Also learning</h3>
        {total > 0 && <span className="text-xs text-gray-400">{total}</span>}
      </div>

      <div className="mt-4 flex flex-col gap-1">
        {error ? (
          <p className="text-xs text-red-600">Could not load people.</p>
        ) : !peers ? (
          <p className="text-xs text-gray-400">Loading…</p>
        ) : peers.length === 0 ? (
          <p className="text-xs text-gray-400">No one else has this skill yet.</p>
        ) : (
          shown.map(p => <PeerRow key={p.user_id} p={p} />)
        )}
      </div>

      {peers && peers.length > COLLAPSED && (
        <button
          type="button"
          onClick={() => setExpanded(v => !v)}
          className="mt-2 w-full cursor-pointer text-center text-xs font-medium text-gray-500 hover:text-gray-800"
        >
          {expanded ? 'Show less' : `Show ${peers.length - COLLAPSED} more`}
        </button>
      )}
    </div>
  )
}

function PeerRow({ p }: { p: SkillPeer }) {
  const name = personName(p)
  const s = STATUS[p.status]
  return (
    <Link
      to={`/dashboard/profile/${p.user_id}`}
      className="flex items-center gap-3 rounded-xl p-2 transition hover:bg-gray-50"
    >
      {p.avatar_url ? (
        <img src={p.avatar_url} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" />
      ) : (
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-purple-100 text-xs font-semibold text-purple-700">
          {name.charAt(0).toUpperCase()}
        </div>
      )}
      <span className="min-w-0 flex-1 truncate text-sm font-medium text-black">{name}</span>
      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${s.cls}`}>{s.label}</span>
    </Link>
  )
}
