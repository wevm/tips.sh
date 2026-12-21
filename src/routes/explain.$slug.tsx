import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { Highlights } from '#/lib/Highlights'
import { Mermaid } from '#/lib/Mermaid'
import type * as Pages from '#/lib/Pages'
import * as PagesFns from '#/lib/Pages.fns'

// An AI-written page that explains one topic across every TIP about it. A missing or outdated
// page is written in the browser's request, while the outdated one stays on screen.
export const Route = createFileRoute('/explain/$slug')({
  loader: async ({ params }) => {
    const topic = params.slug.replace(/-/g, ' ')
    return { topic, ...(await PagesFns.get({ data: topic })) }
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.page?.title ?? loaderData?.topic ?? 'Explain'} | TIPs` },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: ExplainPage,
})

function ExplainPage() {
  const loaded = Route.useLoaderData()
  const writing =
    loaded.found && !loaded.fresh ? `Writing this page from ${loaded.found} TIPs…` : undefined
  const [page, setPage] = useState<Pages.Page | null>(loaded.page)
  const [status, setStatus] = useState(writing)

  useEffect(() => {
    setPage(loaded.page)
    setStatus(writing)
    if (!writing) return
    let live = true
    PagesFns.write({ data: loaded.topic })
      .then((next) => {
        if (!live) return
        setPage(next)
        setStatus(undefined)
      })
      .catch((e: Error) => live && setStatus(`Could not write this page: ${e.message}`))
    return () => {
      live = false
    }
  }, [loaded, writing])

  return (
    <div className="tip-layout">
      <main className="tip-article">
        <nav aria-label="Breadcrumb" style={{ marginBottom: '2em' }}>
          <Link to="/" style={{ fontSize: '0.9rem', color: 'var(--color-text-muted)' }}>
            ← All TIPs
          </Link>
        </nav>
        <article>
          <header className="tip-frontmatter">
            <h1>{page?.title ?? loaded.topic}</h1>
            <p style={{ fontSize: '0.85em', color: 'var(--color-text-muted)' }}>
              {loaded.found
                ? (status ?? 'Written by AI from the TIPs below. The TIPs are the spec.')
                : 'No TIP matches this topic.'}
            </p>
          </header>
          <div className="tip-body" dangerouslySetInnerHTML={{ __html: page?.html ?? '' }} />
          {page && (
            <>
              <h2>Sources</h2>
              <ul>
                {page.sources.map((s) => (
                  <li key={s.number}>
                    <Link to="/$tipId" params={{ tipId: s.number }}>
                      TIP-{s.number}
                    </Link>
                    : {s.title} ({s.status})
                  </li>
                ))}
              </ul>
            </>
          )}
        </article>
      </main>
      <Highlights targetSelector=".tip-body" />
      <Mermaid targetSelector=".tip-body" />
    </div>
  )
}
