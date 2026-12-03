import { createFileRoute } from '@tanstack/react-router'
import { ArticleBody } from '@tempoxyz/ds/marketing'
import { useMemo } from 'react'
import { FileTextIcon } from '@tempoxyz/ds/arsenal/icons'
import { GitHubMark } from '#/lib/Brand'
import * as Config from '#/lib/Config'
import { ContentsInline, ContentsRail } from '#/lib/Contents'
import { Highlights } from '#/lib/Highlights'
import { Mermaid } from '#/lib/Mermaid'
import { TipNumber, TipRefs, formatDate, statusOf } from '#/lib/Status'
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
  // A stable object, so a change elsewhere never rewrites the text (which
  // would drop focus, selection and scroll inside it).
  const body = useMemo(() => ({ __html: html }), [html])
  const source = tip.pr
    ? tip.pr.url
    : `https://github.com/tempoxyz/tempo/blob/main/tips/tip-${tip.number}.md`
  const status = statusOf(tip.status, !!tip.pr)
  const contents = headings.map((h) => ({ ...h, text: <ContentsLabel text={h.text} /> }))

  // The byline: who wrote it and when, as one line of text.
  const byline = [
    tip.authors,
    tip.createdAt && <time dateTime={tip.createdAt}>{formatDate(tip.createdAt)}</time>,
  ].filter(Boolean)
  const sourceLabel = tip.pr ? `Proposed in PR #${tip.pr.number} on GitHub` : 'View on GitHub'

  return (
    <main id="content" className="reader">
      <article>
        <header className="reader-hero">
          <p className="reader-eyebrow">
            <span aria-hidden="true">
              TIP-
              <TipNumber value={tip.number} />
            </span>
            <span aria-hidden="true"> · </span>
            <span>{status.label}</span>
          </p>
          <h1 className="reader-title">
            <span className="sr-only">TIP-{tip.number}: </span>
            <TipRefs text={tip.title} />
          </h1>
          {byline.length > 0 && (
            <p className="reader-byline">
              {byline.map((part, i) => (
                <span key={i}>
                  {i > 0 && <span aria-hidden="true"> · </span>}
                  {part}
                </span>
              ))}
            </p>
          )}
          <div className="reader-actions">
            <a
              className="icon-button"
              href={source}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={sourceLabel}
              title={sourceLabel}
            >
              <GitHubMark />
            </a>
            {/* The Markdown route serves numbered TIPs, not suffixed proposals (1016-1). */}
            {/^\d+$/.test(tip.number) && (
              <a
                className="icon-button"
                href={`/${tip.number}.md`}
                aria-label="View as Markdown"
                title="View as Markdown"
              >
                <FileTextIcon />
              </a>
            )}
          </div>
        </header>

        <div className="reader-layout">
          <ContentsRail headings={contents} />
          <div className="reader-column">
            <ContentsInline headings={contents} />
            <ArticleBody className="tip-body" dangerouslySetInnerHTML={body} />
          </div>
        </div>
      </article>
      <Highlights targetSelector=".tip-body" />
      <Mermaid targetSelector=".tip-body" />
    </main>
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
