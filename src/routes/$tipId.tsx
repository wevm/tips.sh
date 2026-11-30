import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import * as Config from '#/lib/Config'
import { ArrowUpRight, ChevronRight } from '#/lib/Brand'
import { Highlights } from '#/lib/Highlights'
import { Mermaid } from '#/lib/Mermaid'
import { Status, TipNumber, TipRefs, formatDate } from '#/lib/Status'
import * as Tips from '#/lib/Tips.fns'

export const Route = createFileRoute('/$tipId')({
  loader: async ({ params }) => {
    const tipId = params.tipId.replace(/\.md$/, '')
    const tip = await Tips.get({ data: tipId })
    return { tip, html: tip.html }
  },
  head: ({ loaderData }) => {
    const tip = loaderData?.tip
    const title = tip ? `TIP-${tip.number}: ${tip.title}` : 'Tempo TIP'
    const description = tip?.abstract?.slice(0, 160) || 'A Tempo Improvement Proposal'
    const url = tip ? `${Config.baseUrl}/${tip.number}` : Config.baseUrl

    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:type', content: 'article' },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:url', content: url },
        {
          property: 'og:image',
          content: tip ? `${Config.baseUrl}/og/${tip.number}.png` : undefined,
        },
        { property: 'og:image:width', content: '1200' },
        { property: 'og:image:height', content: '630' },
        { name: 'twitter:card', content: 'summary_large_image' },
        {
          name: 'twitter:image',
          content: tip ? `${Config.baseUrl}/og/${tip.number}.png` : undefined,
        },
      ],
      links: [
        { rel: 'canonical', href: url },
        {
          rel: 'stylesheet',
          href: 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css',
        },
      ],
      scripts: tip
        ? [
            {
              type: 'application/ld+json',
              children: JSON.stringify({
                '@context': 'https://schema.org',
                '@type': 'TechArticle',
                headline: title,
                description,
                url,
                author: tip.authors
                  ? tip.authors.split(',').map((a: string) => ({
                      '@type': 'Person',
                      name: a.trim(),
                    }))
                  : undefined,
              }),
            },
          ]
        : [],
    }
  },
  component: TipPage,
})

function TipPage() {
  const { tip, html } = Route.useLoaderData()
  const headings = useMemo(() => extractHeadings(html), [html])
  const activeId = useActiveHeading(headings)
  const hasContents = headings.length >= 2
  useRailFollows(activeId)
  // A stable object, so a change of the current section never rewrites the
  // text (which would drop focus, selection and scroll inside it).
  const body = useMemo(() => ({ __html: html }), [html])

  const links = (
    <ul className="tip-links">
      <li>
        {tip.pr ? (
          <a href={tip.pr.url} target="_blank" rel="noopener noreferrer">
            Proposed in PR #{tip.pr.number}
            <ArrowUpRight />
          </a>
        ) : (
          <a
            href={`https://github.com/tempoxyz/tempo/blob/main/tips/tip-${tip.number}.md`}
            target="_blank"
            rel="noopener noreferrer"
          >
            View on GitHub
            <ArrowUpRight />
          </a>
        )}
      </li>
      {/* The Markdown route serves numbered TIPs, not suffixed proposals (1016-1). */}
      {/^\d+$/.test(tip.number) && (
        <li>
          <a href={`/${tip.number}.md`}>
            Markdown
            <ChevronRight />
          </a>
        </li>
      )}
    </ul>
  )

  return (
    <main className="page tip" id="content">
      <article>
        <header className="page-grid tip-hero">
          <div className="tip-hero-label">
            <span className="tip-hero-number" aria-hidden="true">
              TIP-
              <TipNumber value={tip.number} />
            </span>
            <Status status={tip.status} isPr={!!tip.pr} />
          </div>
          <h1 className="tip-title">
            <span className="sr-only">TIP-{tip.number}: </span>
            <TipRefs text={tip.title} />
          </h1>
          <TipMeta
            authors={tip.authors}
            createdAt={tip.createdAt}
            protocolVersion={tip.protocolVersion}
            links={links}
          />
        </header>

        <div className="page-grid tip-content">
          <div className="tip-rail">
            {hasContents && (
              <nav className="tip-rail-contents" aria-label="Contents">
                <p className="toc-heading">Contents</p>
                <Contents headings={headings} activeId={activeId} />
              </nav>
            )}
          </div>

          <div className="tip-main">
            {hasContents && (
              <nav aria-label="Contents" className="toc-compact-nav">
                <details className="toc-compact">
                  <summary>Contents</summary>
                  <Contents headings={headings} activeId={activeId} />
                </details>
              </nav>
            )}
            <div className="tip-body" dangerouslySetInnerHTML={body} />
          </div>
        </div>
      </article>
      <Highlights targetSelector=".tip-body" />
      <Mermaid targetSelector=".tip-body" />
    </main>
  )
}

function TipMeta({
  authors,
  createdAt,
  protocolVersion,
  links,
}: {
  authors: string
  createdAt: string
  protocolVersion: string
  links: ReactNode
}) {
  return (
    <dl className="tip-meta" aria-label="Proposal details">
      {authors && (
        <div className="tip-meta-pair">
          <dt>Authors</dt>
          <dd>{authors}</dd>
        </div>
      )}
      {createdAt && (
        <div className="tip-meta-pair">
          <dt>Created</dt>
          <dd>
            <time dateTime={createdAt}>{formatDate(createdAt)}</time>
          </dd>
        </div>
      )}
      {protocolVersion && (
        <div className="tip-meta-pair">
          <dt>Protocol version</dt>
          <dd>{protocolVersion}</dd>
        </div>
      )}
      <div className="tip-meta-pair">
        <dt>Source</dt>
        <dd>{links}</dd>
      </div>
    </dl>
  )
}

/** A heading in the contents. Level 1 is a part of the text (its own `#`), 2 a section, 3 a subsection. */
type Heading = { id: string; text: string; level: number }

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

function decodeEntities(text: string) {
  return text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] !== '#') return entities[code.toLowerCase()] ?? match
    const point =
      code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1))
    return Number.isFinite(point) ? String.fromCodePoint(point) : match
  })
}

function extractHeadings(html: string): Heading[] {
  const re = /<h([23])\s+([^>]*)>([\s\S]*?)<\/h\1>/g
  const out: Heading[] = []
  let m: RegExpExecArray | null
  while ((m = re.exec(html))) {
    const id = m[2].match(/\bid="([^"]+)"/)?.[1]
    // Tags out, reading quoted attributes whole: a value may hold "->".
    const text = decodeEntities(
      m[3]
        .replace(/<(?:[^>"']|"[^"]*"|'[^']*')*>/g, '')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    if (!id || !text) continue
    const level = /\bdata-part\b/.test(m[2]) ? 1 : Number(m[1])
    out.push({ id, text, level })
  }
  return out
}

/** Keeps the current item in view inside the contents rail, scrolling the rail itself, never the window. */
function useRailFollows(activeId: string | null) {
  useEffect(() => {
    if (!activeId) return
    const rail = document.querySelector<HTMLElement>('.tip-rail')
    const link = rail?.querySelector<HTMLElement>(`.toc-link[href="#${CSS.escape(activeId)}"]`)
    if (!rail || !link || rail.scrollHeight <= rail.clientHeight) return
    // The sticky rail is the link's offset parent.
    const top = link.offsetTop
    if (top < rail.scrollTop || top + link.offsetHeight > rail.scrollTop + rail.clientHeight) {
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
      rail.scrollTo({ top: top - rail.clientHeight / 3, behavior: reduce ? 'instant' : 'smooth' })
    }
  }, [activeId])
}

/** The heading whose section is in view: the last one above the top of the window. */
function useActiveHeading(headings: Heading[]) {
  const [activeId, setActiveId] = useState<string | null>(null)

  useEffect(() => {
    if (headings.length === 0) return

    const update = () => {
      const offset = 120
      // If scrolled to the bottom, activate the last heading
      const scrollBottom = window.scrollY + window.innerHeight
      if (scrollBottom >= document.documentElement.scrollHeight - 4) {
        setActiveId(headings[headings.length - 1].id)
        return
      }
      // Otherwise pick the last heading whose top is above the offset
      let current: string | null = null
      for (const h of headings) {
        const el = document.getElementById(h.id)
        if (!el) continue
        if (el.getBoundingClientRect().top - offset <= 0) current = h.id
        else break
      }
      setActiveId(current ?? headings[0].id)
    }

    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [headings])

  return activeId
}

function Contents({ headings, activeId }: { headings: Heading[]; activeId: string | null }) {
  return (
    <ol className="toc-list">
      {headings.map((h) => (
        <li
          key={h.id}
          className="toc-item"
          data-level={h.level}
          data-active={activeId === h.id || undefined}
        >
          <a
            className="toc-link"
            href={`#${h.id}`}
            aria-current={activeId === h.id ? 'location' : undefined}
            aria-label={h.text}
          >
            <ContentsLabel text={h.text} />
          </a>
        </li>
      ))}
    </ol>
  )
}

/**
 * A contents label: TIP references kept whole, and long identifiers free to
 * break after an underscore or after a dot between two letters
 * (AccountKeychain.isAdminKey), never mid-word.
 */
function ContentsLabel({ text }: { text: string }) {
  return text.split(/(TIP-\d+(?:-\d+)?)/g).map((part, i) =>
    i % 2 ? (
      <span className="tip-ref" key={i}>
        {part}
      </span>
    ) : (
      part
        .split(/(?<=_)|(?<=[A-Za-z]\.)(?=[A-Za-z])/)
        .flatMap((s, j, all) => (j < all.length - 1 ? [s, <wbr key={`${i}-${j}`} />] : [s]))
    ),
  )
}
