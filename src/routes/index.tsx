import { useEffect, useMemo, useRef, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { ArticleIndex, Hero, Section } from '@tempoxyz/ds/marketing'
import { useQueryState, parseAsString } from 'nuqs'
import * as Tips from '#/lib/Tips.fns'
import * as Search from '#/lib/Search.fns'
import * as Config from '#/lib/Config'
import { RouterLink } from '#/lib/RouterLink'
import { formatDate, statusOf } from '#/lib/Status'
import { SearchField } from '#/lib/TipParts'
import type * as SearchTypes from '#/lib/Search'
import type * as TipTypes from '#/lib/Tips'

export const Route = createFileRoute('/')({
  loader: () => Tips.list(),
  head: () => ({
    meta: [
      { title: 'Tempo Improvement Proposals' },
      {
        name: 'description',
        content:
          'A collection of specifications defining protocol changes and enhancements to the Tempo blockchain.',
      },
      { name: 'robots', content: 'index,follow' },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: 'Tempo Improvement Proposals' },
      {
        property: 'og:description',
        content:
          'A collection of specifications defining protocol changes and enhancements to the Tempo blockchain.',
      },
      { property: 'og:url', content: `${Config.baseUrl}/` },
      { property: 'og:image', content: `${Config.baseUrl}/og/index.png` },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '630' },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:image', content: `${Config.baseUrl}/og/index.png` },
      {
        name: 'twitter:title',
        content: 'Tempo Improvement Proposals',
      },
      {
        name: 'twitter:description',
        content:
          'A collection of specifications defining protocol changes and enhancements to the Tempo blockchain.',
      },
    ],
    links: [{ rel: 'canonical', href: `${Config.baseUrl}/` }],
  }),
  component: TipsIndex,
})

const listName = 'tips'

/**
 * A snippet with each TIP reference kept on one line, including one the
 * search marked in part (TIP-<mark>20</mark>), so the marks stay balanced
 * inside the span.
 */
const snippetReference =
  /(?:<mark>TIP<\/mark>|TIP)-(?:<mark>\d+<\/mark>|\d+)(?:-(?:<mark>\d+<\/mark>|\d+))?/g

function snippetHtml(snippet: string) {
  return snippet.replace(snippetReference, '<span class="tip-ref">$&</span>')
}

type Row = {
  number: string
  title: string
  status: string
  isPr: boolean
  createdAt?: string
  snippet?: string
}

function TipsIndex() {
  const tips = Route.useLoaderData()
  const [query, setQuery] = useQueryState('q', parseAsString.withDefault(''))
  const [status, setStatus] = useQueryState('status', parseAsString.withDefault(''))
  const [results, setResults] = useState<SearchTypes.Result[] | null>(null)
  const [searching, setSearching] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(null)
  const latestRequest = useRef(0)

  const trimmed = query.trim()
  const isSearching = trimmed.length > 0

  const byNumber = useMemo(() => new Map(tips.map((t) => [t.number, t])), [tips])

  // Search results carry no PR, so their status comes from the list.
  const resultRows = useMemo<Row[]>(
    () =>
      (results ?? []).map((r) => {
        const tip = byNumber.get(r.number)
        return {
          number: r.number,
          title: r.title,
          status: tip?.status ?? r.status,
          isPr: !!tip?.pr,
          createdAt: tip?.createdAt,
          snippet: r.snippet,
        }
      }),
    [results, byNumber],
  )

  // Newest first, as a DS index lists its articles.
  const tipRows = useMemo<Row[]>(
    () =>
      [...tips]
        .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
        .map((t: TipTypes.Summary) => ({
        number: t.number,
        title: t.title,
        status: t.status,
        isPr: !!t.pr,
        createdAt: t.createdAt,
      })),
    [tips],
  )

  useEffect(() => {
    if (!trimmed) {
      latestRequest.current += 1
      setResults(null)
      setSearching(false)
      return
    }

    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(async () => {
      // Only the newest request may set the results.
      const request = ++latestRequest.current
      setSearching(true)
      try {
        const r = await Search.query({ data: trimmed })
        if (request === latestRequest.current) setResults(r)
      } catch {
        if (request === latestRequest.current) setResults([])
      } finally {
        if (request === latestRequest.current) setSearching(false)
      }
    }, 200)

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [trimmed])

  const rows = isSearching ? resultRows : tipRows
  const pending = isSearching && (!results || searching)

  // The index filters by the status's label; the URL keeps its key (?status=draft).
  const items = rows.map((row) => {
    const info = statusOf(row.status, row.isPr)
    return {
      href: `/${row.number}`,
      kind: `TIP-${row.number}`,
      label: info.label,
      title: row.title,
      date: row.createdAt ? formatDate(row.createdAt) : undefined,
      dateTime: row.createdAt?.slice(0, 10),
      description: row.snippet ? (
        <span dangerouslySetInnerHTML={{ __html: snippetHtml(row.snippet) }} />
      ) : undefined,
    }
  })
  const labelOf = new Map<string, string>()
  const keyOf = new Map<string, string>()
  for (const tip of tips) {
    const info = statusOf(tip.status, !!tip.pr)
    labelOf.set(info.key, info.label)
    keyOf.set(info.label, info.key)
  }
  const value = labelOf.get(status) ?? null

  const announcement = isSearching
    ? pending
      ? 'Searching…'
      : `${items.length} ${items.length === 1 ? 'result' : 'results'}`
    : `${items.length} ${items.length === 1 ? 'TIP' : 'TIPs'}`

  return (
    <main id="content">
      <Hero
        description="A collection of specifications defining protocol changes and enhancements to the Tempo blockchain."
        form="index"
        title="Tempo Improvement Proposals"
      />
      <Section close aria-labelledby={`${listName}-heading`}>
        <p className="sr-only" aria-live="polite">
          {announcement}
        </p>
        <ArticleIndex
          aside={
            <SearchField value={query} onChange={setQuery} controls={`${listName}-articles`} />
          }
          heading={<span id={`${listName}-heading`}>{isSearching ? 'Results' : 'All proposals'}</span>}
          items={pending ? [] : items}
          messages={{
            empty: pending ? 'Searching…' : 'No TIPs found.',
            filters: 'Filter TIPs by status',
          }}
          name={listName}
          onValueChange={(label) => setStatus(label ? (keyOf.get(label) ?? null) : null)}
          render={<RouterLink />}
          value={value}
        />
      </Section>
    </main>
  )
}
