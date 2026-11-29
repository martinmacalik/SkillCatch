import type { BlockType } from '@/lib/learn-queries'

// What a freshly added block starts with — empty on purpose: the editors show
// placeholders, so there's nothing to delete before typing. Shared by Learn pages
// and Teach materials.
export const BLOCK_TEMPLATES: Record<BlockType, Record<string, unknown>> = {
  heading:       { level: 2, text: '' },
  text:          { text: '' },
  callout:       { tone: 'tip', text: '' },
  resource_list: { items: [{ title: '', url: '', description: '' }] },
  flashcards:    { cards: [{ front: '', back: '' }] },
  checklist:     { items: [{ text: '', done: false }] },
}
