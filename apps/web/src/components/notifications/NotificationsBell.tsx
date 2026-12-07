import { useEffect, useRef, useState } from 'react'
import { BookOpen, CheckCircle2, ClipboardList, Clock, MessageCircle, RotateCcw, UserPlus, XCircle } from 'lucide-react'
import { formatDue } from '@/lib/teach-assignments-queries'
import { Bell } from 'reicon-react'
import { useNavigate } from 'react-router-dom'
import { useNotifications } from '@/hooks/useNotifications'
import type { AppNotification } from '@/lib/notification-queries'

function timeAgo(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  return new Date(iso).toLocaleDateString()
}

export function NotificationsBell() {
  const navigate = useNavigate()
  const { items, unreadCount, markAllRead } = useNotifications()
  const [open, setOpen] = useState(false)
  // unread at the moment the popup opened — they stay highlighted while it's open
  const [freshIds, setFreshIds] = useState<Set<string>>(new Set())
  const rootRef = useRef<HTMLDivElement>(null)

  const toggle = () => {
    if (open) {
      setOpen(false)
      return
    }
    setFreshIds(new Set(items.filter(n => !n.read_at).map(n => n.id)))
    setOpen(true)
    void markAllRead()
  }

  // close on click outside / Escape
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const goToSkill = (name?: string | null) => {
    setOpen(false)
    // SkillsPage opens "Add Skills" with this search prefilled
    navigate('/dashboard/skills', name ? { state: { addQuery: name } } : undefined)
  }

  const go = (path: string) => {
    setOpen(false)
    navigate(path)
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        onClick={toggle}
        className="relative flex h-9 w-9 items-center justify-center rounded-full bg-gray-200 sm:h-11 sm:w-11 transition hover:bg-gray-300"
        title="Notifications"
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
      >
        <Bell className="h-4 w-4 text-gray-600" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-xl">
          <p className="border-b border-gray-100 px-4 py-3 text-sm font-semibold text-gray-900">Notifications</p>
          <div className="max-h-96 overflow-y-auto">
            {items.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-gray-400">Nothing here yet.</p>
            ) : (
              items.map(n => (
                <NotificationRow key={n.id} n={n} fresh={freshIds.has(n.id)} onGoToSkill={goToSkill} onGo={go} />
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function NotificationRow({
  n,
  fresh,
  onGoToSkill,
  onGo,
}: {
  n: AppNotification
  fresh: boolean
  onGoToSkill: (name?: string | null) => void
  onGo: (path: string) => void
}) {
  const ok =
    n.type === 'skill_approved' || n.type === 'license_approved' || n.type === 'student_accepted'
    || (n.type === 'assignment_reviewed' && n.data.decision === 'done')
  const neutral = n.type === 'student_request'
  return (
    <div className={`flex gap-3 border-b border-gray-50 px-4 py-3 last:border-b-0 ${fresh ? 'bg-purple-50/60' : ''}`}>
      {n.type === 'material_shared' ? (
        <BookOpen className="mt-0.5 h-5 w-5 shrink-0 text-purple-600" />
      ) : n.type === 'assignment_new' || n.type === 'assignment_submitted' ? (
        <ClipboardList className="mt-0.5 h-5 w-5 shrink-0 text-purple-600" />
      ) : n.type === 'assignment_due_soon' ? (
        <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
      ) : n.type === 'assignment_comment' ? (
        <MessageCircle className="mt-0.5 h-5 w-5 shrink-0 text-purple-600" />
      ) : n.type === 'assignment_reviewed' && n.data.decision === 'returned' ? (
        <RotateCcw className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
      ) : neutral ? (
        <UserPlus className="mt-0.5 h-5 w-5 shrink-0 text-purple-600" />
      ) : ok ? (
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
      ) : (
        <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-500" />
      )}
      <div className="min-w-0 flex-1">
        <NotificationBody n={n} onGoToSkill={onGoToSkill} onGo={onGo} />
        <p className="mt-1 text-[11px] text-gray-400">{timeAgo(n.created_at)}</p>
      </div>
    </div>
  )
}

const actionLink = 'mt-1.5 text-xs font-semibold text-purple-700 hover:underline'

function NotificationBody({
  n,
  onGoToSkill,
  onGo,
}: {
  n: AppNotification
  onGoToSkill: (name?: string | null) => void
  onGo: (path: string) => void
}) {
  switch (n.type) {
    case 'skill_approved':
      return (
        <>
          <p className="text-sm text-gray-900">
            Your skill <span className="font-semibold">{n.data.skill_name}</span> was approved.
          </p>
          <p className="mt-0.5 text-xs text-gray-500">Everyone can find and add it now.</p>
        </>
      )
    case 'skill_rejected':
      return (
        <>
          <p className="text-sm text-gray-900">
            Your skill <span className="font-semibold">{n.data.skill_name}</span> was rejected.
          </p>
          <p className="mt-0.5 text-xs text-gray-500">Reason: {n.data.reason}</p>
          {n.data.duplicate_of_name && (
            <button onClick={() => onGoToSkill(n.data.duplicate_of_name)} className={actionLink}>
              Add “{n.data.duplicate_of_name}” instead →
            </button>
          )}
        </>
      )
    case 'license_approved':
      return (
        <>
          <p className="text-sm text-gray-900">
            {n.data.kind === 'edit' ? 'Your license changes were approved.' : 'Your teaching license was approved.'}
          </p>
          {n.data.rejected_skills?.length ? (
            <p className="mt-0.5 text-xs text-gray-500">
              Not approved: {n.data.rejected_skills.join(', ')}. Fix the proof under your license and resubmit.
            </p>
          ) : (
            <p className="mt-0.5 text-xs text-gray-500">Students can now find you on the pages of your skills.</p>
          )}
          <button onClick={() => onGo('/dashboard/teach')} className={actionLink}>
            Open Teach →
          </button>
        </>
      )
    case 'license_rejected':
      return (
        <>
          <p className="text-sm text-gray-900">
            {n.data.kind === 'edit' ? 'Your license changes were not approved.' : 'Your teaching license was not approved.'}
          </p>
          {n.data.reason && <p className="mt-0.5 text-xs text-gray-500">Reason: {n.data.reason}</p>}
          <button onClick={() => onGo('/dashboard/teach')} className={actionLink}>
            Fix and resubmit →
          </button>
        </>
      )
    case 'student_request':
      return (
        <>
          <p className="text-sm text-gray-900">
            <span className="font-semibold">{n.data.student_name}</span> wants to learn{' '}
            <span className="font-semibold">{n.data.skill_name}</span> with you.
          </p>
          <button onClick={() => onGo('/dashboard/teach')} className={actionLink}>
            Review request →
          </button>
        </>
      )
    case 'student_accepted':
      return (
        <p className="text-sm text-gray-900">
          <span className="font-semibold">{n.data.teacher_name}</span> accepted you as a student of{' '}
          <span className="font-semibold">{n.data.skill_name}</span>.
        </p>
      )
    case 'material_shared':
      return (
        <>
          <p className="text-sm text-gray-900">
            <span className="font-semibold">{n.data.other_name}</span> shared a material:{' '}
            <span className="font-semibold">{n.data.title}</span>
          </p>
          <p className="mt-0.5 text-xs text-gray-500">{n.data.skill_name}</p>
          <button onClick={() => onGo(`/dashboard/learn/${n.data.skill_node_id}?material=${n.data.material_id}`)} className={actionLink}>
            Open →
          </button>
        </>
      )
    case 'assignment_new':
    case 'assignment_submitted':
    case 'assignment_reviewed':
    case 'assignment_comment':
    case 'assignment_due_soon': {
      const d = n.data
      // where the student vs. the teacher works on it
      const studentLink = `/dashboard/learn/${d.skill_node_id}?assignment=${d.assignment_id}`
      const teacherLink = `/dashboard/teach/class/${d.skill_node_id}?assignment=${d.assignment_id}${d.student_id ? `&student=${d.student_id}` : ''}`
      const forTeacher = n.type === 'assignment_submitted' || (n.type === 'assignment_comment' && d.to_role === 'teacher')
      return (
        <>
          <p className="text-sm text-gray-900">
            {n.type === 'assignment_new' ? (
              <><span className="font-semibold">{d.other_name}</span> gave you a new assignment: <span className="font-semibold">{d.title}</span></>
            ) : n.type === 'assignment_submitted' ? (
              <><span className="font-semibold">{d.other_name}</span> submitted <span className="font-semibold">{d.title}</span></>
            ) : n.type === 'assignment_reviewed' ? (
              d.decision === 'done' ? (
                <>
                  <span className="font-semibold">{d.title}</span> was marked done.
                  {d.xp ? <span className="font-semibold text-purple-700"> +{d.xp} XP</span> : null}
                </>
              ) : (
                <><span className="font-semibold">{d.title}</span> was returned. Take a look at the feedback.</>
              )
            ) : n.type === 'assignment_due_soon' ? (
              <><span className="font-semibold">{d.title}</span> is due {d.due_at ? formatDue(d.due_at) : 'soon'}. Don’t forget to hand it in.</>
            ) : (
              <><span className="font-semibold">{d.other_name}</span> commented on <span className="font-semibold">{d.title}</span></>
            )}
          </p>
          <p className="mt-0.5 text-xs text-gray-500">{d.skill_name}</p>
          <button onClick={() => onGo(forTeacher ? teacherLink : studentLink)} className={actionLink}>
            {forTeacher && n.type === 'assignment_submitted' ? 'Review →' : 'Open →'}
          </button>
        </>
      )
    }
  }
}
