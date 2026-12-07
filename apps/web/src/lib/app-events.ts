// Tiny app-wide events over window, for components that don't share state.
//   profile:refresh → TopBar reloads XP / coins / avatar / name
//   timer:stopped   → heatmaps reload their data
//   timer:started   → Time Tracker card shows a session started elsewhere (global search)
//   tour:start      → replay the onboarding tour (Help page)

type AppEvent = 'profile:refresh' | 'timer:stopped' | 'timer:started' | 'tour:start'

export function emitAppEvent(name: AppEvent) {
  window.dispatchEvent(new Event(name))
}

export function onAppEvent(name: AppEvent, handler: () => void): () => void {
  window.addEventListener(name, handler)
  return () => window.removeEventListener(name, handler)
}
