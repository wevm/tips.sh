/**
 * A TIP's contents as plain text. From 1280px it sits in the left margin and
 * sticks, with the section being read in black and the rest receded, so the
 * list doubles as the reading position. Below 1280px it folds into one
 * "Contents" line over the text.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'

export type Heading = { id: string; text: ReactNode; level: number }

/**
 * The id of the heading whose section is being read: the last one whose top
 * has passed a third of the way down the viewport, or the last heading once
 * the page reaches its end. Absent above the first heading.
 */
function useCurrent(ids: readonly string[], root: { current: HTMLElement | null }) {
  const [current, setCurrent] = useState<string | undefined>(undefined)
  const key = ids.join('\n')

  useEffect(() => {
    const document = root.current?.ownerDocument
    const window = document?.defaultView
    if (!document || !window) return

    const headings = key
      .split('\n')
      .map((id) => document.getElementById(id))
      .filter((heading) => heading !== null)
    if (headings.length === 0) return

    let frame = 0
    const update = () => {
      frame = 0
      const page = document.documentElement
      const end =
        page.scrollHeight > window.innerHeight &&
        window.scrollY + window.innerHeight >= page.scrollHeight - 1
      const line = window.innerHeight / 3
      let next: string | undefined
      for (const heading of headings)
        if (heading.getBoundingClientRect().top <= line) next = heading.id
      setCurrent(end ? headings.at(-1)!.id : next)
    }
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update)
    }

    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [key, root])

  return current
}

function List({ headings, current }: { headings: readonly Heading[]; current?: string }) {
  return (
    <ol className="contents-list">
      {headings.map((heading) => (
        <li key={heading.id} data-level={heading.level}>
          <a href={`#${heading.id}`} aria-current={heading.id === current ? 'location' : undefined}>
            {heading.text}
          </a>
        </li>
      ))}
    </ol>
  )
}

/** The margin list, shown from 1280px. */
export function ContentsRail({ headings }: { headings: readonly Heading[] }) {
  const root = useRef<HTMLElement>(null)
  const current = useCurrent(
    headings.map((heading) => heading.id),
    root,
  )

  if (headings.length === 0) return null
  return (
    <nav ref={root} className="contents-rail" aria-label="Contents">
      <List headings={headings} current={current} />
    </nav>
  )
}

/** The folded list over the text, shown below 1280px. */
export function ContentsInline({ headings }: { headings: readonly Heading[] }) {
  if (headings.length === 0) return null
  return (
    <details className="contents-inline">
      <summary>Contents</summary>
      <nav aria-label="Contents">
        <List headings={headings} />
      </nav>
    </details>
  )
}
