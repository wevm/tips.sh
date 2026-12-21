/** GitHub → D1 sync for TIPs. KV stores the sync lock and GitHub metadata caches. */

import * as Tips from './Tips'

function ghHeaders(token?: string): Record<string, string> {
  const h: Record<string, string> = {
    Accept: 'application/vnd.github.v3+json',
    'User-Agent': 'Tips',
  }
  if (token) h.Authorization = `Bearer ${token}`
  return h
}

type GithubFetch = (url: string) => Promise<Response>

function createGithubFetch(token?: string): GithubFetch {
  let activeToken = token
  return async (url) => {
    const requestToken = activeToken
    const response = await fetch(url, { headers: ghHeaders(requestToken) })
    if (response.status !== 401 || !requestToken) return response

    activeToken = undefined
    console.warn('[sync] GitHub token rejected; retrying public requests without authentication')
    return fetch(url, { headers: ghHeaders() })
  }
}

async function firstCommitDate(path: string, githubFetch: GithubFetch): Promise<string> {
  try {
    const res = await githubFetch(
      `https://api.github.com/repos/tempoxyz/tempo/commits?path=${encodeURIComponent(path)}&per_page=100&page=1`,
    )
    if (!res.ok) return new Date().toISOString().slice(0, 10)
    // GitHub returns newest first by default; get the Link header for last page
    const link = res.headers.get('link')
    if (link) {
      const lastMatch = link.match(/<([^>]+)>;\s*rel="last"/)
      if (lastMatch) {
        const lastRes = await githubFetch(lastMatch[1])
        if (lastRes.ok) {
          const commits = (await lastRes.json()) as Array<{
            commit: { committer: { date: string } }
          }>
          if (commits.length > 0)
            return commits[commits.length - 1].commit.committer.date.slice(0, 10)
        }
      }
    }
    // Single page — take the last (oldest) commit
    const commits = (await res.json()) as Array<{ commit: { committer: { date: string } } }>
    if (commits.length > 0) return commits[commits.length - 1].commit.committer.date.slice(0, 10)
  } catch {}
  return new Date().toISOString().slice(0, 10)
}

/** Cached creation date for a merged tip file. Once known, it doesn't change. */
async function cachedFirstCommitDate(
  path: string,
  githubFetch: GithubFetch,
  kv?: KVNamespace,
): Promise<string> {
  if (!kv) return firstCommitDate(path, githubFetch)
  const cacheKey = `tips:created_at:${path}`
  const cached = await kv.get(cacheKey)
  if (cached) return cached
  const date = await firstCommitDate(path, githubFetch)
  // Cache permanently; merged file creation dates don't change.
  await kv.put(cacheKey, date)
  return date
}

async function raw(repo: string, ref: string, path: string, githubFetch: GithubFetch) {
  const res = await githubFetch(`https://raw.githubusercontent.com/${repo}/${ref}/${path}`)
  if (!res.ok) throw new Error(`Failed to fetch ${path}@${repo}/${ref}: ${res.status}`)
  return res.text()
}

export type TipRow = {
  number: string
  title: string
  authors: string
  status: string
  abstract: string
  content: string
  filename: string
  protocolVersion: string
  prJson: string
  createdAt: string
}

type CachedPrTips = {
  sha: string
  rows: TipRow[]
}

type CachedMergedTip = {
  sha: string
  row: TipRow
}

type TipPath = {
  path: string
  sha: string
}

type PullRequestFile = {
  filename: string
  status: string
}

// A TIP can require raw content plus two commit-history pages. Keep enough
// headroom for the tree request and one unauthenticated retry.
const mergedCacheBatchSize = 15
const prCacheTtl = 7 * 24 * 60 * 60
const prFilesPageSize = 10
// Bump when PR discovery or content identity changes so stale entries are re-evaluated.
const prCacheVersion = 5

function parseTipRow(content: string, filename: string, prJson: string, createdAt: string): TipRow {
  const { number, title } = Tips.parseTitle(content)
  const pvMatch = content.match(/\*\*Protocol Version\*\*[:\s]*(.+)/i)
  return {
    number,
    title,
    authors: Tips.parseAuthors(content),
    status: Tips.parseStatus(content),
    abstract: Tips.parseAbstract(content),
    content,
    filename,
    protocolVersion: pvMatch ? pvMatch[1].trim() : '',
    prJson,
    createdAt,
  }
}

async function fetchMergedTip(
  tipPath: TipPath,
  githubFetch: GithubFetch,
  kv?: KVNamespace,
): Promise<TipRow> {
  const [content, createdAt] = await Promise.all([
    raw('tempoxyz/tempo', 'main', tipPath.path, githubFetch),
    cachedFirstCommitDate(tipPath.path, githubFetch, kv),
  ])
  return parseTipRow(content, tipPath.path.replace('tips/', ''), '', createdAt)
}

async function fetchPrTipFiles(
  prNumber: number,
  githubFetch: GithubFetch,
): Promise<PullRequestFile[]> {
  const tipFiles: PullRequestFile[] = []
  let page = 1
  while (true) {
    const response = await githubFetch(
      `https://api.github.com/repos/tempoxyz/tempo/pulls/${prNumber}/files?per_page=${prFilesPageSize}&page=${page}`,
    )
    if (!response.ok) throw new Error(`GitHub PR files API error: ${response.status}`)

    const files = (await response.json()) as PullRequestFile[]
    tipFiles.push(
      ...files.filter(
        (file) =>
          file.filename.startsWith('tips/tip-') &&
          file.filename.endsWith('.md') &&
          (file.status === 'added' || file.status === 'modified'),
      ),
    )
    if (files.length < prFilesPageSize) return tipFiles
    page++
  }
}

async function fetchPrTips(githubFetch: GithubFetch, kv?: KVNamespace): Promise<TipRow[]> {
  // Paginate through all open PRs
  const allPrs: Array<{
    number: number
    title: string
    body: string | null
    html_url: string
    created_at: string
    head: { ref: string; repo: { full_name: string } | null; sha: string }
  }> = []
  let page = 1
  while (true) {
    const res = await githubFetch(
      `https://api.github.com/repos/tempoxyz/tempo/pulls?state=open&per_page=100&page=${page}`,
    )
    // An incomplete PR list would drop every proposal from the site, so fail the
    // sync and keep the last good snapshot instead (e.g. GitHub rate limits).
    if (!res.ok) throw new Error(`GitHub pulls API error: ${res.status}`)
    const prs = (await res.json()) as typeof allPrs
    if (prs.length === 0) break
    allPrs.push(...prs)
    if (prs.length < 100) break
    page++
  }

  const tipPrs = allPrs.filter((pr) => /tip/i.test(pr.title) || /tip/i.test(pr.body ?? ''))

  const results: TipRow[] = []

  // Process each PR in isolation: a single failure must not discard the
  // entire list (e.g. fork PR with deleted branch, transient 5xx, etc.).
  for (const pr of tipPrs) {
    const cacheKey = `tips:pr:v${prCacheVersion}:${pr.number}`
    let cached: CachedPrTips | null | undefined
    try {
      cached = await kv?.get<CachedPrTips>(cacheKey, 'json')
      if (cached?.sha === pr.head.sha) {
        results.push(...cached.rows)
        continue
      }

      const tipFiles = await fetchPrTipFiles(pr.number, githubFetch)
      // Fork PRs live on `<owner>/<repo>`, not `tempoxyz/tempo`.
      const headRepo = pr.head.repo?.full_name ?? 'tempoxyz/tempo'
      const rows: TipRow[] = []
      for (const tipFile of tipFiles) {
        // Branch URLs can serve an older revision from GitHub's raw-content cache.
        const content = await raw(headRepo, pr.head.sha, tipFile.filename, githubFetch)
        rows.push(
          parseTipRow(
            content,
            tipFile.filename.replace('tips/', ''),
            JSON.stringify({
              number: pr.number,
              url: pr.html_url,
              branch: pr.head.ref,
              repo: headRepo,
            }),
            pr.created_at?.slice(0, 10) || new Date().toISOString().slice(0, 10),
          ),
        )
      }
      results.push(...rows)
      // A cache-write failure must not fall through to the cached-rows
      // fallback below, which would duplicate this PR's rows.
      try {
        await kv?.put(cacheKey, JSON.stringify({ sha: pr.head.sha, rows }), {
          expirationTtl: prCacheTtl,
        })
      } catch (e) {
        console.warn(`[sync] caching PR #${pr.number} failed: ${(e as Error).message}`)
      }
    } catch (e) {
      // Keep serving the last inspected revision rather than dropping the PR.
      if (cached) {
        console.warn(`[sync] using cached PR #${pr.number}: ${(e as Error).message}`)
        results.push(...cached.rows)
      } else {
        console.warn(`[sync] skipping PR #${pr.number}: ${(e as Error).message}`)
      }
    }
  }

  return results
}

/** Fetch all TIPs (merged + open PRs) from GitHub. */
export async function fetchAllTips(token?: string): Promise<TipRow[]>
export async function fetchAllTips(
  token: string | undefined,
  kv: KVNamespace,
): Promise<TipRow[] | undefined>
export async function fetchAllTips(
  token?: string,
  kv?: KVNamespace,
): Promise<TipRow[] | undefined> {
  const githubFetch = createGithubFetch(token)
  const treeRes = await githubFetch(
    'https://api.github.com/repos/tempoxyz/tempo/git/trees/main?recursive=1',
  )
  if (!treeRes.ok) throw new Error(`GitHub API error: ${treeRes.status}`)

  const tree = (await treeRes.json()) as {
    tree: Array<{ path: string; type: string; sha: string }>
  }
  const tipPaths = tree.tree.filter((f) => f.type === 'blob' && /^tips\/tip-\d+\.md$/.test(f.path))

  let mergedDetails: TipRow[]
  if (kv) {
    const cachedTips = await Promise.all(
      tipPaths.map(async (tipPath) => ({
        tipPath,
        cached: await kv.get<CachedMergedTip>(`tips:merged:${tipPath.path}`, 'json'),
      })),
    )
    const uncachedTips = cachedTips.filter(({ tipPath, cached }) => cached?.sha !== tipPath.sha)
    if (uncachedTips.length > 0) {
      await Promise.all(
        uncachedTips.slice(0, mergedCacheBatchSize).map(async ({ tipPath }) => {
          const row = await fetchMergedTip(tipPath, githubFetch, kv)
          await kv.put(`tips:merged:${tipPath.path}`, JSON.stringify({ sha: tipPath.sha, row }))
        }),
      )
      return
    }
    mergedDetails = cachedTips.map(({ cached }) => cached!.row)
  } else {
    mergedDetails = await Promise.all(
      tipPaths.map((tipPath) => fetchMergedTip(tipPath, githubFetch)),
    )
  }

  const prTips = await fetchPrTips(githubFetch, kv)

  // Count how many times each number appears across merged + PR TIPs
  const countByNumber = new Map<string, number>()
  for (const d of mergedDetails) countByNumber.set(d.number, (countByNumber.get(d.number) ?? 0) + 1)
  for (const d of prTips) countByNumber.set(d.number, (countByNumber.get(d.number) ?? 0) + 1)

  const mergedNumbers = new Set(mergedDetails.map((d) => d.number))
  const oldestPrByNumber = new Map<string, number>()
  for (const d of prTips) {
    const prNumber = (JSON.parse(d.prJson) as { number: number }).number
    const oldestPr = oldestPrByNumber.get(d.number)
    if (oldestPr === undefined || prNumber < oldestPr) oldestPrByNumber.set(d.number, prNumber)
  }

  // Keep the oldest proposal at the canonical number until a TIP is merged.
  const seenByBase = new Map<string, number>()
  const prTipsResolved = prTips.map((d) => {
    const total = countByNumber.get(d.number) ?? 1
    if (total <= 1) return d
    const prNumber = (JSON.parse(d.prJson) as { number: number }).number
    if (!mergedNumbers.has(d.number) && prNumber === oldestPrByNumber.get(d.number)) return d
    const idx = (seenByBase.get(d.number) ?? 0) + 1
    seenByBase.set(d.number, idx)
    return { ...d, number: `${d.number}-${idx}` }
  })

  return [...mergedDetails, ...prTipsResolved]
}

/** Attempt sync with KV-based lock. Returns false if already syncing. */
export async function trySync(): Promise<boolean> {
  const { env } = await import('cloudflare:workers')
  const kv = env.TIPS_KV
  const lock = await kv.get('tips:syncing')
  if (lock) return false
  await kv.put('tips:syncing', '1', { expirationTtl: 120 })
  try {
    const token = (env as unknown as Record<string, unknown>).GITHUB_TOKEN as string | undefined
    const allTips = await fetchAllTips(token, kv)
    if (allTips) await writeToD1(env.DB, allTips)
  } finally {
    await kv.delete('tips:syncing')
  }
  return true
}

async function writeToD1(db: D1Database, allTips: TipRow[]) {
  // Clear content table and reinsert all rows
  await db.batch([db.prepare('DELETE FROM tips')])

  const stmt = db.prepare(
    'INSERT INTO tips (number, title, authors, status, abstract, content, filename, protocol_version, pr_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  )
  await db.batch(
    allTips.map((d) =>
      stmt.bind(
        d.number,
        d.title,
        d.authors,
        d.status,
        d.abstract,
        d.content,
        d.filename,
        d.protocolVersion,
        d.prJson,
        d.createdAt,
      ),
    ),
  )

  // Rebuild FTS index from content table
  await db.batch([db.prepare(`INSERT INTO tips_fts(tips_fts) VALUES ('rebuild')`)])
}
