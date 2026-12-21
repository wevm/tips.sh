/** Types and parsing helpers for Tempo Improvement Proposals. */

/** Summary of a TIP for list views. */
export type Summary = {
  number: string
  title: string
  filename: string
  status: string
  pr?: PrInfo | undefined
}

/** Full detail of a TIP including content. */
export type Detail = {
  filename: string
  content: string
  html: string
  number: string
  title: string
  authors: string
  abstract: string
  status: string
  protocolVersion: string
  createdAt: string
  pr?: PrInfo | undefined
}

/** Pull request metadata for proposed TIPs. */
export type PrInfo = {
  number: number
  url: string
  branch: string
  /** The repository of the PR's head branch, such as a fork. Absent in rows synced before it existed. */
  repo?: string | undefined
}

/** Parse YAML frontmatter into key-value pairs. */
export function parseFrontmatter(content: string): Record<string, string> {
  const match = content.match(/^---\n([\s\S]*?)\n---/)
  if (!match) return {}
  const fm: Record<string, string> = {}
  for (const line of match[1].split('\n')) {
    const idx = line.indexOf(':')
    if (idx > 0) fm[line.slice(0, idx).trim()] = line.slice(idx + 1).trim()
  }
  return fm
}

/** Derive a slug from the first two words of a title, lowercased. */
function titleSlug(title: string): string {
  return title.trim().split(/\s+/).slice(0, 2).join('-').toLowerCase()
}

/** Extract TIP number and title from content. */
export function parseTitle(content: string): { number: string; title: string } {
  const fm = parseFrontmatter(content)
  if (fm.id && fm.title) {
    const num = fm.id.match(/TIP-(\d+)/)?.[1]
    return { number: num ?? titleSlug(fm.title), title: fm.title }
  }
  const match = content.match(/^# TIP-(\d+):\s*(.+)$/m)
  if (match) return { number: match[1], title: match[2].trim() }
  const titleMatch = content.match(/^# TIP-\S+:\s*(.+)$/m)
  if (titleMatch) return { number: titleSlug(titleMatch[1].trim()), title: titleMatch[1].trim() }
  return { number: '0', title: 'Unknown' }
}

/** Extract status from frontmatter or body. */
export function parseStatus(content: string): string {
  const fm = parseFrontmatter(content)
  if (fm.status) return fm.status
  const match = content.match(/\*\*Status\*\*[:\s]*(.+)/i)
  return match ? match[1].trim() : 'Draft'
}

/** Extract the abstract section. */
export function parseAbstract(content: string): string {
  const match = content.match(/## Abstract\s*\n([\s\S]*?)(?=\n## )/i)
  return match ? match[1].trim() : ''
}

/** Extract authors from frontmatter. */
export function parseAuthors(content: string): string {
  const fm = parseFrontmatter(content)
  return fm.authors ?? ''
}

/** Hex SHA-256 of a string. */
export async function sha256(content: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(content))
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** The URL slug of an explainer's topic, such as `configurable-accounts`. */
export function slug(topic: string) {
  return topic
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}
