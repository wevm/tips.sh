/** AI-written explainers that aggregate every TIP about one topic, such as a precompile or a concept. */

import * as Markdown from './Markdown'
import * as Search from './Search'
import * as Tips from './Tips'

/** A TIP that a page draws on. */
export type Source = { number: string; title: string; status: string }

/** A saved explainer. */
export type Page = {
  slug: string
  title: string
  markdown: string
  html: string
  sources: Source[]
}

type Row = Source & { content: string; pr_json: string }

const model = 'claude-sonnet-5-5'
// Bump when the prompt changes, so every page is written again.
const version = 'v1'
// Bump when the page's rendering changes, so saved pages are rendered again from their Markdown.
const renderer = 'tempo-1'
const options = { untrusted: true, diagrams: 'tempo' } as const
const maxHits = 8
const maxSources = 12
const maxChars = 40_000
const dailyLimit = 200

/** The TIP numbers a TIP lists under `related` in its frontmatter. */
export function related(content: string) {
  return [...(Tips.parseFrontmatter(content).related ?? '').matchAll(/TIP-(\d+)/gi)].map(
    (m) => m[1],
  )
}

async function rows(db: D1Database, numbers: string[]) {
  if (!numbers.length) return []
  const { results } = await db
    .prepare(
      `SELECT number, title, status, content, pr_json FROM tips WHERE number IN (${numbers.map(() => '?').join(',')})`,
    )
    .bind(...numbers)
    .all<Row>()
  return results
}

/** The TIPs a topic's page draws on: the search hits, then the TIPs they list as related. */
export async function sources(db: D1Database, topic: string) {
  const ranked = (await Search.run(db, topic)).slice(0, maxHits).map((r) => r.number)
  const hits = await rows(db, ranked)
  const extra = [...new Set(hits.flatMap((r) => related(r.content)))].filter(
    (n) => !ranked.includes(n),
  )
  const byNumber = new Map([...hits, ...(await rows(db, extra))].map((r) => [r.number, r]))
  return [...ranked, ...extra].flatMap((n) => byNumber.get(n) ?? []).slice(0, maxSources)
}

/** Identifies a page's inputs: when a source TIP changes, the page is written again. */
export function hash(topic: string, rows: Row[]) {
  return Tips.sha256(
    [version, model, topic, ...rows.map((r) => r.number + r.status + r.content)].join('\0'),
  )
}

/** Returns the saved page and whether it still matches its sources. */
export async function read(db: D1Database, topic: string) {
  const found = await sources(db, topic)
  const [digest, row] = await Promise.all([
    hash(topic, found),
    db
      .prepare('SELECT * FROM pages WHERE slug = ?')
      .bind(Tips.slug(topic))
      .first<Omit<Page, 'sources'> & { sources: string; hash: string; renderer: string }>(),
  ])
  if (row && row.renderer !== renderer) {
    row.html = await Markdown.render(row.markdown, options)
    await db
      .prepare('UPDATE pages SET html = ?, renderer = ? WHERE slug = ?')
      .bind(row.html, renderer, row.slug)
      .run()
  }
  const page = row ? { ...row, sources: JSON.parse(row.sources) as Source[] } : null
  return { found, digest, page, fresh: row?.hash === digest }
}

/** Writes the topic's page with the model, unless the saved one still matches its sources. */
export async function write(env: Env, topic: string) {
  const { found, digest, page, fresh } = await read(env.DB, topic)
  if (fresh || !found.length) return page

  const { ANTHROPIC_API_KEY: key } = env as Env & { ANTHROPIC_API_KEY?: string }
  if (!key) throw new Error('This deployment has no model key.')
  const counter = `pages:count:${new Date().toISOString().slice(0, 10)}`
  const count = Number((await env.TIPS_KV.get(counter)) ?? 0)
  if (count >= dailyLimit) throw new Error('Too many pages written today. Try again tomorrow.')
  await env.TIPS_KV.put(counter, String(count + 1), { expirationTtl: 2 * 24 * 60 * 60 })

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model,
      max_tokens: 8000,
      system,
      messages: [{ role: 'user', content: prompt(topic, found) }],
    }),
  })
  if (!res.ok) throw new Error(`The model request failed with ${res.status}.`)
  const text = ((await res.json()) as { content: { text?: string }[] }).content
    .map((c) => c.text ?? '')
    .join('')

  const heading = /^\s*#\s+(.+)\n+/.exec(text)
  const markdown = heading ? text.slice(heading[0].length) : text
  const next: Page = {
    slug: Tips.slug(topic),
    title: heading?.[1]?.trim() ?? topic,
    markdown,
    html: await Markdown.render(markdown, options),
    sources: found.map(({ number, title, status, pr_json }) => ({
      number,
      title,
      status: pr_json ? 'Proposed' : status,
    })),
  }
  await env.DB.prepare(
    'INSERT OR REPLACE INTO pages (slug, title, markdown, html, sources, hash, renderer, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  )
    .bind(
      next.slug,
      next.title,
      next.markdown,
      next.html,
      JSON.stringify(next.sources),
      digest,
      renderer,
      Date.now(),
    )
    .run()
  return next
}

const system = `You write explainers for tips.sh, the site of Tempo Improvement Proposals (TIPs). A reader searched for one topic, such as a precompile or a concept, and you get every TIP about it. Write one page that gives the full picture of the topic across those TIPs.

- Explain, do not specify. Write for an engineer or integrator new to the topic: what it is, why it exists, how the parts fit, and how it works today. Leave exact encodings, storage layouts and gas tables to the TIPs, and link to them.
- Prefer diagrams. Use \`\`\`mermaid fences (flowchart, sequenceDiagram, stateDiagram-v2, classDiagram) wherever a flow, lifecycle or relationship reads better as a picture. Two to four diagrams is typical.
- Use free-form sections, not the TIP template. A short code snippet or interface is fine when it makes a point.
- Show how the TIPs build on each other: which TIP introduced what, which ones extend or replace it, and in which protocol version.
- Respect status. Describe Mainnet behavior as current. Call out Testnet, Scheduled, Draft and Proposed TIPs as upcoming, and Cancelled or Withdrawn ones only when they explain a design choice.
- Cite claims with links to TIPs, as [TIP-1028](/1028) or [TIP-1028](/1028#abstract). Say only what the TIPs say. Where they leave something open, say so.
- Answer in Markdown only, with no HTML. Start with one \`# \` heading that names the topic. End with a "Related TIPs" list with one line per TIP.`

function prompt(topic: string, found: Row[]) {
  const tips = found
    .map(
      (r) =>
        `<tip number="${r.number}" title="${r.title}" status="${r.pr_json ? 'Proposed' : r.status}">\n${r.content.slice(0, maxChars)}\n</tip>`,
    )
    .join('\n\n')
  return `Topic: ${topic}\n\n${tips}`
}
