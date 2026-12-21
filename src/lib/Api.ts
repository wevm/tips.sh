/** JSON API for other sites that render TIPs: `GET /api/tips` and `GET /api/tips/:id`. */

import * as Tips from './Tips'

/** A TIP row as the sync writes it to D1. */
export type Row = {
  number: string
  title: string
  authors: string
  status: string
  abstract: string
  content: string
  filename: string
  protocol_version: string
  pr_json: string
  created_at: string
}

/** A TIP in the list, or a revision proposed in an open pull request. */
export type Tip = {
  /** The tips.sh path segment, such as `1107`, or `1190-1` for a revision in a pull request. */
  id: string
  /** The TIP number, or null when the TIP has no number yet. */
  number: number | null
  /** The revision index of a pull request that proposes another version of a TIP, or null. */
  revision: number | null
  title: string
  description: string
  status: string
  protocolVersion: string
  authors: string
  related: string[]
  createdAt: string
  /** The TIP's page on tips.sh. */
  url: string
  /** Where the text comes from: `main` of tempoxyz/tempo, or an open pull request. */
  source:
    | { type: 'main'; url: string }
    | { type: 'pull'; number: number; url: string; branch: string; repository: string }
}

/** A TIP with its Markdown body and the other versions of the same TIP. */
export type Detail = Tip & {
  /** The body without frontmatter and title, with every relative link made absolute. */
  markdown: string
  /** The other versions of this TIP: the merged TIP and the revisions in open pull requests. */
  versions: Tip[]
}

const repository = 'tempoxyz/tempo'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'If-None-Match',
  'Access-Control-Expose-Headers': 'ETag',
}

const columns =
  'number, title, authors, status, abstract, content, filename, protocol_version, pr_json, created_at'
const order = 'ORDER BY CAST(number AS INTEGER), number'

/** Answers a request under `/api/`, or returns undefined for any other path. */
export async function handle(
  request: Request,
  options: handle.Options,
): Promise<Response | undefined> {
  const url = new URL(request.url)
  if (!url.pathname.startsWith('/api/')) return undefined
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (request.method !== 'GET' && request.method !== 'HEAD')
    return error(405, 'The API only answers GET requests.')

  if (url.pathname === '/api/tips') {
    const rows = await options.db.prepare(`SELECT ${columns} FROM tips ${order}`).all<Row>()
    return json(request, { tips: rows.results.map((row) => summary(row, options)) })
  }

  const match = url.pathname.match(/^\/api\/tips\/(?:tip-(?=\d))?([a-z0-9-]+)$/i)
  if (!match) return error(404, 'No such endpoint. Use /api/tips or /api/tips/:id.')

  const id = match[1].toLowerCase()
  const base = id.replace(/-\d+$/, '')
  const rows = await options.db
    .prepare(`SELECT ${columns} FROM tips WHERE number = ? OR number LIKE ? ${order}`)
    .bind(base, `${base}-%`)
    .all<Row>()
  const versions = rows.results.filter((row) => /^\d*$/.test(row.number.slice(base.length + 1)))
  const row = versions.find((entry) => entry.number === id)
  if (!row) return error(404, `TIP ${id} does not exist. /api/tips lists every TIP.`)

  return json(request, detail(row, { ...options, versions }))
}

export declare namespace handle {
  type Options = {
    /** The D1 database that the sync writes. */
    db: D1Database
    /** The origin of tips.sh pages, such as `https://tips.sh`. */
    baseUrl: string
  }
}

/** Returns the list entry of a TIP row. */
export function summary(row: Row, options: summary.Options): Tip {
  const fm = Tips.parseFrontmatter(row.content)
  const ids = row.number.match(/^(\d+)(?:-(\d+))?$/)
  const pr = row.pr_json ? (JSON.parse(row.pr_json) as Tips.PrInfo) : undefined
  return {
    id: row.number,
    number: ids ? Number(ids[1]) : null,
    revision: ids?.[2] ? Number(ids[2]) : null,
    title: row.title,
    description: fm.description ?? row.abstract.split('\n\n')[0] ?? '',
    status: row.status,
    protocolVersion: row.protocol_version || fm.protocolVersion || '',
    authors: row.authors,
    related: fm.related ? fm.related.split(',').map((entry) => entry.trim()) : [],
    createdAt: row.created_at,
    url: `${options.baseUrl}/${row.number}`,
    source: pr
      ? {
          type: 'pull',
          number: pr.number,
          url: pr.url,
          branch: pr.branch,
          repository: pr.repo ?? repository,
        }
      : { type: 'main', url: `https://github.com/${repository}/blob/main/tips/${row.filename}` },
  }
}

export declare namespace summary {
  type Options = {
    /** The origin of tips.sh pages, such as `https://tips.sh`. */
    baseUrl: string
  }
}

/** Returns a TIP row with its Markdown body and its other versions. */
export function detail(row: Row, options: detail.Options): Detail {
  const pr = row.pr_json ? (JSON.parse(row.pr_json) as Tips.PrInfo) : undefined
  const repo = pr?.repo ?? repository
  const ref = pr ? pr.branch : 'main'
  const body = row.content
    .replace(/^---\n[\s\S]*?\n---\n*/, '')
    .replace(/^# .+\n+/, '')
    .replace(/^\*\*Protocol Version\*\*.*\n+/, '')
    .replace(/^---\n+/, '')
  return {
    ...summary(row, options),
    markdown: absolute(body, {
      baseUrl: options.baseUrl,
      files: `https://github.com/${repo}/blob/${ref}/tips/`,
      images: `https://raw.githubusercontent.com/${repo}/${ref}/tips/`,
    }),
    versions: options.versions
      .filter((entry) => entry.number !== row.number)
      .map((entry) => summary(entry, options)),
  }
}

export declare namespace detail {
  type Options = summary.Options & {
    /** Every row of the TIP's number, including the row itself. */
    versions: readonly Row[]
  }
}

/**
 * Returns Markdown with each relative link and image made absolute: a link to another TIP opens
 * its tips.sh page, an image loads from GitHub's raw files, and any other file opens on GitHub.
 * Fenced code blocks stay as they are.
 */
export function absolute(markdown: string, options: absolute.Options): string {
  const images = imageLabels(markdown)
  let fenced = false
  return markdown
    .split('\n')
    .map((line) => {
      if (/^\s*(```|~~~)/.test(line)) {
        fenced = !fenced
        return line
      }
      if (fenced) return line
      return line
        .replace(
          /(!?)(\[[^\]]*\]\(\s*<?)([^)\s>]+)/g,
          (_, bang: string, open: string, target: string) =>
            `${bang}${open}${resolve(target, { ...options, image: bang === '!' })}`,
        )
        .replace(
          /^(\s*\[([^\]]+)\]:\s*<?)(\S+?)(>?(?:\s|$))/,
          (_, open: string, label: string, target: string, close: string) =>
            `${open}${resolve(target, { ...options, image: images.has(label.toLowerCase()) })}${close}`,
        )
        .replace(
          /\b(href|src)="([^"]+)"/g,
          (_, name: string, target: string) =>
            `${name}="${resolve(target, { ...options, image: name === 'src' })}"`,
        )
    })
    .join('\n')
}

export declare namespace absolute {
  type Options = {
    /** The origin of tips.sh pages, such as `https://tips.sh`. */
    baseUrl: string
    /** The URL that relative file links resolve against. */
    files: string
    /** The URL that relative images resolve against. */
    images: string
  }
}

// The labels of reference definitions that an image uses, as in `![Flow][flow]` or `![flow]`.
function imageLabels(markdown: string) {
  const labels = new Set<string>()
  const text = markdown.replace(/^\s*(```|~~~)[\s\S]*?^\s*\1.*$/gm, '')
  for (const match of text.matchAll(/!\[([^\]]*)\](?:\[([^\]]*)\])?(?!\()/g))
    labels.add((match[2] || match[1]).toLowerCase())
  return labels
}

function resolve(target: string, options: absolute.Options & { image: boolean }) {
  if (/^([a-z][a-z0-9+.-]*:|#|\/\/)/i.test(target)) return target
  const tip = target.match(/^(?:\.\/|\/)?tip-(\d+)\.md((?:[?#].*)?)$/)
  if (tip) return `${options.baseUrl}/${tip[1]}${tip[2]}`
  if (target.startsWith('/')) return `${options.baseUrl}${target}`
  return new URL(target, options.image ? options.images : options.files).toString()
}

async function json(request: Request, value: unknown) {
  const body = JSON.stringify(value)
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body))
  const bytes = Array.from(new Uint8Array(digest).slice(0, 16))
  const etag = `"${bytes.map((byte) => byte.toString(16).padStart(2, '0')).join('')}"`
  const headers = {
    ...cors,
    'Cache-Control':
      'public, max-age=60, s-maxage=300, stale-while-revalidate=86400, stale-if-error=604800',
    'Content-Type': 'application/json; charset=utf-8',
    ETag: etag,
  }
  if (request.headers.get('If-None-Match') === etag)
    return new Response(null, { status: 304, headers })
  return new Response(request.method === 'HEAD' ? null : body, { headers })
}

function error(status: number, message: string) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: {
      ...cors,
      'Cache-Control': 'public, max-age=60',
      'Content-Type': 'application/json; charset=utf-8',
    },
  })
}
