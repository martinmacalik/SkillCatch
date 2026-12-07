import { NavLink, useNavigate } from 'react-router-dom'
import {
  Home,
  Message,
  Puzzle,
  BookOpen,
  Compass,
  GraduationCap,
  Logout2,
  type IconComponent,
} from 'reicon-react'
import { supabase } from '@/lib/supabaseClient'

// tour = same data-tour names as the Sidebar → the onboarding finds whichever nav is visible
const navItems: { icon: IconComponent; to: string; tour: string; end?: boolean }[] = [
  { icon: Home,     to: '/dashboard',          tour: 'nav-overview', end: true },
  { icon: Message,  to: '/dashboard/chats',    tour: 'nav-chats' },
  { icon: Puzzle,   to: '/dashboard/skills',   tour: 'nav-skills' },
  { icon: BookOpen, to: '/dashboard/learn',    tour: 'nav-learn' },
  { icon: Compass,  to: '/dashboard/discover', tour: 'nav-discover' },
  { icon: GraduationCap, to: '/dashboard/teach', tour: 'nav-teach' },
]

export function BottomNav() {
  const navigate = useNavigate()

  const handleLogout = async () => {
    await supabase.auth.signOut()
    navigate('/')
  }

  return (
    <nav className="2xl:hidden fixed bottom-5 left-1/2 z-50 -translate-x-1/2">
      <div className="flex items-center gap-0.5 rounded-2xl bg-white px-2 py-2 shadow-[0_8px_32px_rgba(0,0,0,0.14)]">
        {navItems.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} data-tour={item.tour}>
            {({ isActive }) => (
              <div
                className={`rounded-xl p-3 transition-colors ${
                  isActive ? 'bg-gradient-to-br from-indigo-50 to-fuchsia-50' : 'hover:bg-gray-50'
                }`}
              >
                <item.icon
                  weight={isActive ? 'Filled' : 'Outline'}
                  className={`h-5 w-5 ${isActive ? 'nav-icon-active' : 'text-gray-400'}`}
                />
              </div>
            )}
          </NavLink>
        ))}

        {/* Divider */}
        <div className="mx-1 h-6 w-px bg-gray-100" />

        {/* Logout */}
        <button
          onClick={handleLogout}
          className="rounded-xl p-3 transition-colors hover:bg-gray-50"
        >
          <Logout2 className="h-5 w-5 text-gray-400" />
        </button>
      </div>
    </nav>
  )
}
