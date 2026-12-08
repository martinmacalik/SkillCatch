import { useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react'
import { asList, asText } from '../content'

interface Card {
  front: string
  back: string
}

/**
 * Flashcards with a 3D flip. Front = white "Question" side, back = purple "Answer"
 * side, so it's always clear which side is up. Both faces sit in the same grid
 * cell, so the card is as tall as the longer side and doesn't jump when flipped.
 */
export function FlashcardsBlock({ content }: { content: Record<string, unknown> }) {
  const cards: Card[] = asList(content.cards)
    .map(c => ({ front: asText(c.front), back: asText(c.back) }))
    .filter(c => c.front.trim() || c.back.trim())
  const [i, setI] = useState(0)
  const [flipped, setFlipped] = useState(false)
  if (cards.length === 0) return null
  const card = cards[i]

  const go = (to: number) => { setI(to); setFlipped(false) }

  return (
    <div className="rounded-2xl py-2">
      {/* key = index: a new card mounts already face-up, without flipping
          back over and showing its answer for a split second */}
      <button
        key={i}
        type="button"
        onClick={() => setFlipped(f => !f)}
        aria-label={flipped ? 'Show question' : 'Show answer'}
        className="group block w-full cursor-pointer perspective-[1200px] focus:outline-none"
      >
        <div
          className={`grid transition-transform duration-500 ease-out transform-3d motion-reduce:transition-none ${
            flipped ? 'rotate-x-180' : ''
          }`}
        >
          <Face side="Question" className="border-gray-200 bg-white group-focus-visible:ring-2 group-focus-visible:ring-purple-300">
            {card.front}
          </Face>
          <Face side="Answer" className="rotate-x-180 border-purple-200 bg-purple-50 group-focus-visible:ring-2 group-focus-visible:ring-purple-300">
            {card.back}
          </Face>
        </div>
      </button>

      <div className="mt-3 flex items-center justify-center gap-4">
        <button
          type="button"
          onClick={() => go(i - 1)}
          disabled={i === 0}
          aria-label="Previous card"
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-gray-200 text-gray-600 transition hover:border-gray-400 disabled:cursor-default disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div className="flex flex-col items-center gap-1.5">
          <div className="flex items-center gap-1">
            {cards.map((_, n) => (
              <span
                key={n}
                className={`h-1.5 rounded-full transition-all ${n === i ? 'w-4 bg-purple-600' : 'w-1.5 bg-gray-200'}`}
              />
            ))}
          </div>
          <span className="text-xs text-gray-400">
            {i + 1} / {cards.length}
          </span>
        </div>

        <button
          type="button"
          onClick={() => go(i + 1)}
          disabled={i === cards.length - 1}
          aria-label="Next card"
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-gray-200 text-gray-600 transition hover:border-gray-400 disabled:cursor-default disabled:opacity-40"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}

function Face({ side, className, children }: { side: 'Question' | 'Answer'; className: string; children: ReactNode }) {
  const answer = side === 'Answer'
  return (
    <div
      className={`col-start-1 row-start-1 flex min-h-40 flex-col rounded-2xl border p-5 shadow-sm backface-hidden ${className}`}
    >
      <span
        className={`w-fit rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
          answer ? 'bg-purple-100 text-purple-700' : 'bg-gray-100 text-gray-500'
        }`}
      >
        {side}
      </span>
      <p className="flex flex-1 items-center justify-center whitespace-pre-line px-2 py-4 text-center text-lg font-medium text-black">
        {children}
      </p>
      <span className={`flex items-center justify-center gap-1 text-xs ${answer ? 'text-purple-400' : 'text-gray-400'}`}>
        <RotateCcw className="h-3 w-3" />
        {answer ? 'Click to see the question' : 'Click to reveal the answer'}
      </span>
    </div>
  )
}
