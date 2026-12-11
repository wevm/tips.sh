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
const version = 'v3'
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
      // Streamed, so a long page doesn't leave the connection idle until it drops.
      stream: true,
      system,
      messages: [{ role: 'user', content: prompt(topic, found) }],
    }),
  })
  if (!res.ok || !res.body) throw new Error(`The model request failed with ${res.status}.`)
  const text = await streamed(res.body)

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

/** Joins the text deltas of a streamed Messages response. */
async function streamed(body: ReadableStream) {
  let text = ''
  let buffer = ''
  const reader = body.getReader()
  const decoder = new TextDecoder()
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const parts = buffer.split('\n')
    buffer = parts.pop() ?? ''
    for (const line of parts) {
      if (!line.startsWith('data: ')) continue
      const event = JSON.parse(line.slice(6)) as {
        type: string
        delta?: { type: string; text?: string }
        error?: { message: string }
      }
      if (event.type === 'error') throw new Error(`The model failed: ${event.error?.message}`)
      if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta')
        text += event.delta.text ?? ''
    }
  }
  return text
}

const system = `You write explainers for tips.sh, the site of Tempo Improvement Proposals (TIPs). A reader searched for one topic, such as a precompile or a concept, and you get every TIP about it. Write one page that gives the full picture of the topic across those TIPs.

The page is half technical blog post, half guide to the TIPs. It should read like Tempo's engineering blog, and a reader should finish knowing which TIP to open for each part.

Read like the blog:
- Open with a short paragraph that says what the thing is, what it lets you do and its status (Mainnet, or upcoming in which protocol version). For example: "Configurable accounts make a Tempo address permanent and its keys replaceable. You can add a backup key or require several approvals without changing your address."
- Then, briefly, the problem it solves, contrasted with how other chains or existing systems work. One everyday analogy at most, and only when it helps.
- Explain how it works step by step for an engineer new to the topic, grounded in one concrete example with names and numbers.
- Name trade-offs, limits and open questions plainly, without hype or marketing words.
- Headings are plain sentences that say what the section covers ("How a blocked transfer is held"), not labels like "Overview".

Map the TIPs:
- Right after the opening, add a short table with one row per TIP that matters to the topic: the TIP, what it adds, and its status and protocol version. Leave out TIPs that are only background.
- Organize the body by the parts of the topic, and say in each section which TIP defines that part ("[TIP-1113](/1113) adds in-place migration"), including when a later TIP extends, changes or replaces an earlier one.
- Keep the TIPs' own names for functions, errors, events and parameters, in code, so readers can find them in the spec. Leave exact encodings, storage layouts and gas tables to the TIPs.
- Respect status. Describe Mainnet behavior as current. Call out Testnet, Scheduled, Draft and Proposed TIPs as upcoming, and Cancelled or Withdrawn ones only when they explain a design choice.
- Cite claims with links to TIPs, as [TIP-1028](/1028) or [TIP-1028](/1028#abstract), about once per paragraph. Say only what the TIPs say. Where they leave something open, say so.

Format:
- Prefer diagrams. Use \`\`\`mermaid fences (flowchart, sequenceDiagram, stateDiagram-v2, classDiagram) wherever a flow, lifecycle or relationship reads better as a picture, with short node labels. Two to four diagrams is typical.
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
