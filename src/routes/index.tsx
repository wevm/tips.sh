import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQueryState, parseAsString } from 'nuqs'
import * as Tips from '#/lib/Tips.fns'
import * as Search from '#/lib/Search.fns'
import * as Config from '#/lib/Config'
import { SearchIcon } from '#/lib/Brand'
import {
  Status,
  TipNumber,
  TipRefs,
  compareStatus,
  formatDate,
  statusOf,
  type Tone,
} from '#/lib/Status'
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

const listId = 'tip-list'

function rowId(number: string) {
  return `tip-row-${number}`
}

function SearchBox({
  value,
  activeId,
  onChange,
  onArrow,
  onCommit,
}: {
  value: string
  activeId?: string
  onChange: (v: string) => void
  onArrow?: (direction: 'up' | 'down') => void
  onCommit?: () => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === '/' && !e.metaKey && !e.ctrlKey) {
        const tag = (e.target as HTMLElement).tagName
        if (tag === 'INPUT' || tag === 'TEXTAREA') return
        e.preventDefault()
        inputRef.current?.focus()
      }
      if (e.key === 'Escape') {
        onChange('')
        inputRef.current?.blur()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onChange])

  return (
    <div className="field" role="search">
      <label className="field-label" htmlFor="tip-search">
        Search
      </label>
      <label className="search">
        <SearchIcon />
        <input
          ref={inputRef}
          id="tip-search"
          className="search-input"
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              onArrow?.('down')
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              onArrow?.('up')
            } else if (e.key === 'Enter') {
              e.preventDefault()
              onCommit?.()
            }
          }}
          placeholder="Search TIPs"
          aria-label="Search TIPs"
          aria-controls={listId}
          aria-activedescendant={activeId}
          aria-keyshortcuts="/"
          autoComplete="off"
          spellCheck={false}
        />
        <kbd className="search-key" aria-hidden="true">
          /
        </kbd>
      </label>
    </div>
  )
}

type Filter = { key: string; label: string; count: number; tone: Tone }

/** A Tab's count. One that changed after the page loaded swaps in; the flag is fixed when it mounts. */
function FilterCount({ value, swap }: { value: number; swap: boolean }) {
  const [swapped] = useState(swap)
  return (
    <span className="filter-count" data-swap={swapped || undefined}>
      {value}
    </span>
  )
}

/**
 * The status filters: DS small Tabs, open work then closed work. A second
 * press clears one. On a phone they fold into one row over the list.
 */
function Filters({
  filters,
  value,
  onChange,
}: {
  filters: Filter[]
  value: string
  onChange: (key: string) => void
}) {
  const [open, setOpen] = useState(false)
  const previous = useRef<Map<string, number> | null>(null)
  useEffect(() => {
    previous.current = new Map(filters.map((f) => [f.key, f.count]))
  })
  const selected = filters.find((f) => f.key === value)
  const groups = [
    filters.filter((f) => f.tone !== 'closed'),
    filters.filter((f) => f.tone === 'closed'),
  ]

  return (
    <div className="filters" role="group" aria-labelledby="filters-label">
      <p className="filters-label" id="filters-label">
        Status
      </p>
      <button
        type="button"
        className="filters-toggle"
        aria-expanded={open}
        aria-controls="filters-list"
        onClick={() => setOpen(!open)}
      >
        <span className="filters-toggle-label">Status</span>
        {selected && (
          <span className="filters-toggle-value">
            <span className="status" data-tone={selected.tone}>
              {selected.label}
            </span>
          </span>
        )}
      </button>
      <div className="filters-list" id="filters-list">
        {groups.map((group, g) =>
          group.length ? (
            <div className="filters-group" key={g}>
              {group.map((f) => {
                const pressed = value === f.key
                const empty = f.count === 0 && !pressed
                const before = previous.current?.get(f.key)
                return (
                  <button
                    key={f.key}
                    type="button"
                    className="filter"
                    aria-pressed={pressed}
                    aria-controls={listId}
                    aria-disabled={empty || undefined}
                    onClick={() => {
                      if (!empty) onChange(pressed ? '' : f.key)
                    }}
                  >
                    {f.label}
                    <FilterCount
                      key={f.count}
                      value={f.count}
                      swap={before !== undefined && before !== f.count}
                    />
                  </button>
                )
              })}
            </div>
          ) : null,
        )}
      </div>
    </div>
  )
}

function TipRow({
  number,
  title,
  status,
  isPr,
  createdAt,
  snippet,
  active,
}: {
  number: string
  title: string
  status: string
  isPr?: boolean
  createdAt?: string
  snippet?: string
  active?: boolean
}) {
  return (
    <Link
      to="/$tipId"
      params={{ tipId: number }}
      id={rowId(number)}
      className="tip-row"
      data-active={active || undefined}
      ref={(el) => {
        if (active && el) el.scrollIntoView({ block: 'nearest' })
      }}
    >
      <span className="tip-row-number">
        <TipNumber value={number} />
      </span>
      <span className="tip-row-title">
        <TipRefs text={title} />
      </span>
      <span className="tip-row-status">
        <Status status={status} isPr={isPr} />
      </span>
      {createdAt && (
        <time className="tip-row-date" dateTime={createdAt}>
          {formatDate(createdAt)}
        </time>
      )}
      {snippet && (
        <p className="tip-row-snippet" dangerouslySetInnerHTML={{ __html: snippetHtml(snippet) }} />
      )}
    </Link>
  )
}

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

/** The list. Its entering motion is decided once, when it mounts, so only a new set of rows rises in. */
function TipList({
  rows,
  entering,
  activeIndex,
}: {
  rows: Row[]
  entering: boolean
  activeIndex: number
}) {
  const [rise] = useState(entering)
  return (
    <ul className="tip-list" data-entering={rise || undefined}>
      {rows.map((row, i) => (
        <li key={row.number} style={{ '--i': Math.min(i, 7) } as CSSProperties}>
          <TipRow
            number={row.number}
            title={row.title}
            status={row.status}
            isPr={row.isPr}
            createdAt={row.createdAt}
            snippet={row.snippet}
            active={i === activeIndex}
          />
        </li>
      ))}
    </ul>
  )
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
  // The query the current results answer; the list remounts when it changes.
  const [resultsFor, setResultsFor] = useState('')
  const [searching, setSearching] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(null)
  const latestRequest = useRef(0)
  const painted = useRef(false)
  const navigate = Route.useNavigate()

  const trimmed = query.trim()
  const isSearching = trimmed.length > 0

  useEffect(() => {
    painted.current = true
  }, [])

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

  const tipRows = useMemo<Row[]>(
    () =>
      tips.map((t: TipTypes.Summary) => ({
        number: t.number,
        title: t.title,
        status: t.status,
        isPr: !!t.pr,
        createdAt: t.createdAt,
      })),
    [tips],
  )

  // Every status keeps its Tab; while searching, the counts follow the results.
  const filters = useMemo(() => {
    const counts = new Map<string, Filter>()
    for (const tip of tips) {
      const info = statusOf(tip.status, !!tip.pr)
      if (!counts.has(info.key))
        counts.set(info.key, { key: info.key, label: info.label, count: 0, tone: info.tone })
    }
    const source = isSearching && results ? resultRows : tipRows
    for (const row of source) {
      const info = statusOf(row.status, row.isPr)
      const entry = counts.get(info.key) ?? {
        key: info.key,
        label: info.label,
        count: 0,
        tone: info.tone,
      }
      entry.count += 1
      counts.set(info.key, entry)
    }
    return [...counts.values()].sort((a, b) => compareStatus(a.key, b.key))
  }, [tips, tipRows, resultRows, isSearching, results])

  // A ?status= key no Tab shows (unknown, or a status only open PRs carry) filters nothing.
  const activeStatus = filters.some((f) => f.key === status) ? status : ''
  const matches = (row: Row) => !activeStatus || statusOf(row.status, row.isPr).key === activeStatus
  const visibleTips = tipRows.filter(matches)
  const visibleResults = resultRows.filter(matches)

  useEffect(() => {
    if (!trimmed) {
      latestRequest.current += 1
      setResults(null)
      setResultsFor('')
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
        if (request !== latestRequest.current) return
        setResults(r)
        setResultsFor(trimmed)
        setActiveIndex(-1)
      } catch {
        if (request !== latestRequest.current) return
        setResults([])
        setResultsFor(trimmed)
      } finally {
        if (request === latestRequest.current) setSearching(false)
      }
    }, 200)

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [trimmed])

  const rows = isSearching ? visibleResults : visibleTips
  const pending = isSearching && !results

  const announcement = isSearching
    ? pending || searching
      ? 'Searching…'
      : visibleResults.length === 0
        ? 'No results found.'
        : `${visibleResults.length} ${visibleResults.length === 1 ? 'result' : 'results'}`
    : `${visibleTips.length} ${visibleTips.length === 1 ? 'TIP' : 'TIPs'}`

  const activeId =
    isSearching && activeIndex >= 0 && activeIndex < visibleResults.length
      ? rowId(visibleResults[activeIndex].number)
      : undefined

  const listKey = `${activeStatus}|${isSearching ? resultsFor : ''}`

  return (
    <main className="page index" id="content">
      <header className="page-grid index-lead">
        <div className="index-lead-lines">
          <h1 className="index-title">Tempo Improvement Proposals</h1>
          <p className="index-subtitle">
            A collection of specifications defining protocol changes and enhancements to the Tempo
            blockchain.
          </p>
        </div>
      </header>

      <div className="page-grid index-body">
        <div className="index-rail">
          <SearchBox
            value={query}
            activeId={activeId}
            onChange={setQuery}
            onArrow={(dir) => {
              if (!visibleResults.length) return
              setActiveIndex((prev) => {
                if (dir === 'down') return prev < visibleResults.length - 1 ? prev + 1 : 0
                return prev > 0 ? prev - 1 : visibleResults.length - 1
              })
            }}
            onCommit={() => {
              if (activeIndex >= 0 && activeIndex < visibleResults.length) {
                navigate({
                  to: '/$tipId',
                  params: { tipId: visibleResults[activeIndex].number },
                })
              }
            }}
          />
          <Filters
            filters={filters}
            value={activeStatus}
            onChange={(key) => {
              setStatus(key || null)
              setActiveIndex(-1)
            }}
          />
        </div>

        <section
          className="index-list"
          id={listId}
          aria-label="List of Tempo Improvement Proposals"
        >
          <p className="sr-only" aria-live="polite">
            {announcement}
          </p>
          {pending ? (
            <p className="tip-list-empty">Searching…</p>
          ) : isSearching && rows.length === 0 ? (
            <p className="tip-list-empty">No results found.</p>
          ) : (
            <TipList
              key={listKey}
              rows={rows}
              entering={painted.current}
              activeIndex={isSearching ? activeIndex : -1}
            />
          )}
        </section>
      </div>
    </main>
  )
}
