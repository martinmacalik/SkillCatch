/*
 * The onboarding tour's content. Edit freely: the component only reads this list.
 *
 * A step = one feature, split into substeps (dots in the card).
 *   target  → data-tour="…" to highlight. The first VISIBLE match wins, so 'nav-learn'
 *             finds the Sidebar on wide screens and the BottomNav everywhere else.
 *             No target (or not visible on this screen) → the card sits in the middle.
 *   click   → the user has to click the highlighted thing (Roblox-style) to go on.
 *             If it isn't on screen, a Next button does the same via `route`.
 *   route   → the page this substep belongs on. Non-click substeps go there by themselves;
 *             for click substeps it's where the click leads.
 *   soon    → "Coming soon" badge: features that are planned, not built yet.
 */

export interface TourSub {
  title?: string // defaults to the step's title
  body: string
  target?: string
  click?: boolean
  route?: string
  soon?: boolean
}

export interface TourStep {
  id: string
  title: string
  subs: TourSub[]
}

export const TOUR_STEPS: TourStep[] = [
  {
    id: 'welcome',
    title: 'Welcome to SkillCatch! 👋',
    subs: [
      {
        body: 'Let’s take a quick look around so you know where everything is. It takes about a minute, and you can skip it anytime.',
        route: '/dashboard',
      },
    ],
  },
  {
    id: 'overview',
    title: 'Overview',
    subs: [
      { target: 'nav-overview', route: '/dashboard', body: 'Overview is your home base. You’ll land here every time you sign in.' },
      { target: 'main', route: '/dashboard', body: 'Your day streak, the skills you’re learning right now and new messages, all in one place.' },
    ],
  },
  {
    id: 'skills',
    title: 'Skills',
    subs: [
      { target: 'nav-skills', click: true, route: '/dashboard/skills', body: 'Everything starts with your skills. Click Skills.' },
      { target: 'main', route: '/dashboard/skills', body: 'Add skills you already have or want to learn, and move them between stages as you progress.' },
    ],
  },
  {
    id: 'learn',
    title: 'Learn',
    subs: [
      { target: 'nav-learn', click: true, route: '/dashboard/learn', body: 'Now let’s learn something. Click Learn.' },
      { target: 'main', route: '/dashboard/learn', body: 'Every skill has its own learning pages. Spot a mistake or know a better way? Suggest an edit and earn SkillCoins.' },
    ],
  },
  {
    id: 'chats',
    title: 'Chats',
    subs: [
      { target: 'nav-chats', click: true, route: '/dashboard/chats', body: 'Learning goes better together. Click Chats.' },
      { target: 'main', route: '/dashboard/chats', body: 'Message people one on one or start a group, share photos and react to messages.' },
    ],
  },
  {
    id: 'discover',
    title: 'Discover',
    subs: [
      { target: 'nav-discover', click: true, route: '/dashboard/discover', body: 'Looking for people who share your skills? Click Discover.' },
      { target: 'main', route: '/dashboard/discover', body: 'Find people by what they know and what they’re learning, and open their profile.' },
      {
        title: 'Discover is growing',
        route: '/dashboard/discover',
        soon: true,
        body: 'Soon Discover becomes a full social feed: posts, progress updates, groups and communities around every skill.',
      },
    ],
  },
  {
    id: 'teach',
    title: 'Teach',
    subs: [
      { target: 'nav-teach', click: true, route: '/dashboard/teach', body: 'Good at something? Share it. Click Teach.' },
      { target: 'main', route: '/dashboard/teach', body: 'Get a teacher license for your skills, then run classes: students, assignments and a library of materials.' },
    ],
  },
  {
    id: 'rewards',
    title: 'SkillCoins & XP',
    subs: [
      { target: 'rewards', click: true, route: '/dashboard/rewards', body: 'You earn SkillCoins and XP as you learn and help others. Click here to see your rewards.' },
      { target: 'main', route: '/dashboard/rewards', body: 'All the ways to earn, and your level path. Something to spend your coins on is on the way.' },
    ],
  },
  {
    id: 'notifications',
    title: 'Notifications',
    subs: [{ target: 'notifications', body: 'New messages, student requests, assignments and approvals show up here.' }],
  },
  {
    id: 'search',
    title: 'Search everything',
    subs: [{ target: 'search', body: 'Find skills, people, pages and actions in one place. Tip: press Ctrl + K from anywhere.' }],
  },
  {
    id: 'profile',
    title: 'Your profile',
    subs: [
      { target: 'profile', click: true, route: '/dashboard/profile-builder', body: 'Last stop: your profile. Click your picture.' },
      { target: 'main', route: '/dashboard/profile-builder', body: 'Build your public page from blocks: about you, photos, your skills and your CV. Others see it when they find you.' },
    ],
  },
  {
    id: 'ai',
    title: 'AI helper',
    subs: [
      {
        soon: true,
        body: 'An AI helper that plans your learning, answers questions about a skill and gives feedback on your practice is in the works.',
      },
    ],
  },
  {
    id: 'done',
    title: 'You’re all set! 🎉',
    subs: [
      {
        route: '/dashboard',
        body: 'A good first move: add a skill you want to learn. You can replay this tour anytime from Help.',
      },
    ],
  },
]
