import { createFileRoute } from '@tanstack/react-router'
import { ArticleBody, ArticleHero, ArticleRail, AsideLayout, Link } from '@tempoxyz/ds/marketing'
import { useMemo, type ReactNode } from 'react'
import * as Config from '#/lib/Config'
import { Highlights } from '#/lib/Highlights'
import { Mermaid } from '#/lib/Mermaid'
import { Status, TipNumber, TipRefs, formatDate } from '#/lib/Status'
import { Page, TipFactLinks, TipFacts } from '#/lib/TipParts'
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

  type Fact = { label: string; value: ReactNode }
  const facts = (
    [
    tip.authors && { label: 'Authors', value: tip.authors },
    tip.createdAt && {
      label: 'Created',
      value: <time dateTime={tip.createdAt}>{formatDate(tip.createdAt)}</time>,
    },
    tip.protocolVersion && { label: 'Protocol version', value: tip.protocolVersion },
    {
      label: 'Source',
      value: (
        <TipFactLinks>
          <Link href={source} icon="external" target="_blank" rel="noopener noreferrer">
            {tip.pr ? `Proposed in PR #${tip.pr.number}` : 'View on GitHub'}
          </Link>
          {/* The Markdown route serves numbered TIPs, not suffixed proposals (1016-1). */}
          {/^\d+$/.test(tip.number) && (
            <Link href={`/${tip.number}.md`}>Markdown</Link>
          )}
        </TipFactLinks>
      ),
    },
    ] as (Fact | '' | undefined)[]
  ).filter((fact): fact is Fact => !!fact)

  return (
    <Page>
      <article>
        <ArticleHero
          align="start"
          className="tip-hero"
          eyebrow={
            <span className="tip-eyebrow">
              <span aria-hidden="true">
                TIP-
                <TipNumber value={tip.number} />
              </span>
              <Status status={tip.status} isPr={!!tip.pr} />
            </span>
          }
          title={
            <>
              <span className="sr-only">TIP-{tip.number}: </span>
              <TipRefs text={tip.title} />
            </>
          }
        >
          <TipFacts facts={facts} />
        </ArticleHero>

        <AsideLayout
          aside={
            <ArticleRail
              className="tip-rail"
              github={source}
              headings={headings.map((h) => ({ id: h.id, text: <ContentsLabel text={h.text} /> }))}
              messages={{ contentsHeading: 'Contents', contents: 'Contents', gitHub: 'Source on GitHub' }}
              title={`TIP-${tip.number}: ${tip.title}`}
              url={`${Config.baseUrl}/${tip.number}`}
            />
          }
        >
          <ArticleBody className="tip-body" dangerouslySetInnerHTML={body} />
        </AsideLayout>
      </article>
      <Highlights targetSelector=".tip-body" />
      <Mermaid targetSelector=".tip-body" />
    </Page>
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
