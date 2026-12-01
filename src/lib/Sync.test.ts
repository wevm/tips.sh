import { describe, expect, it } from 'vite-plus/test'
import { fetchAllTips } from './Sync'

const mergedTip = `# TIP-1000: Merged TIP

**Status** Draft

## Abstract
Merged abstract
`

const proposedTip = `# TIP-1001: Proposed TIP

**Status** Draft

## Abstract
Proposed abstract
`

function json(value: unknown) {
  return new Response(JSON.stringify(value), {
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('fetchAllTips', () => {
  it('paginates and reuses cached PR inspections until its head changes', async () => {
    const originalFetch = globalThis.fetch
    const cache = new Map<string, string>()
    const apiRequests: Array<{ url: string; authorization: string | null }> = []
    let proposedTipUpdatedAt = '2026-08-01T00:00:00Z'
    let proposedTipSha = 'proposed-sha-1'

    const kv = {
      async get(key: string, type?: string) {
        const value = cache.get(key)
        if (!value) return null
        return type === 'json' ? JSON.parse(value) : value
      },
      async put(key: string, value: string) {
        cache.set(key, value)
      },
    } as unknown as KVNamespace

    globalThis.fetch = async (input, init) => {
      const url = input instanceof Request ? input.url : input.toString()
      const authorization = new Headers(init?.headers).get('Authorization')
      if (url.startsWith('https://api.github.com/')) apiRequests.push({ url, authorization })

      if (url.includes('/git/trees/main?recursive=1')) {
        if (authorization) return new Response(null, { status: 401 })
        return json({ tree: [{ path: 'tips/tip-1000.md', type: 'blob', sha: 'merged-sha' }] })
      }
      if (url.includes('/commits?')) {
        return json([{ commit: { committer: { date: '2026-01-01T00:00:00Z' } } }])
      }
      if (url.includes('/pulls?')) {
        return json([
          {
            number: 1,
            title: 'feat(tip-1001): proposed TIP',
            body: null,
            html_url: 'https://github.com/tempoxyz/tempo/pull/1',
            created_at: '2026-08-01T00:00:00Z',
            updated_at: proposedTipUpdatedAt,
            head: { ref: 'tip-1001', repo: { full_name: 'tempoxyz/tempo' }, sha: proposedTipSha },
          },
          {
            number: 2,
            title: 'refactor: preserve startup tip',
            body: null,
            html_url: 'https://github.com/tempoxyz/tempo/pull/2',
            created_at: '2026-08-01T00:00:00Z',
            updated_at: '2026-08-01T00:00:00Z',
            head: { ref: 'startup-tip', repo: { full_name: 'tempoxyz/tempo' }, sha: 'startup-sha' },
          },
        ])
      }
      if (url.includes('/pulls/1/files?')) {
        const page = Number(new URL(url).searchParams.get('page'))
        if (page < 5) {
          return json(
            Array.from({ length: 10 }, (_, index) => ({
              filename: `crates/example-${page}-${index}.rs`,
              status: 'modified',
            })),
          )
        }
        return json([{ filename: 'tips/tip-1001.md', status: 'added' }])
      }
      if (url.includes('/pulls/2/files?')) {
        return json([{ filename: 'crates/consensus/src/tip.rs', status: 'modified' }])
      }
      if (url.includes('/tempoxyz/tempo/main/tips/tip-1000.md')) {
        return new Response(mergedTip)
      }
      if (url.includes(`/tempoxyz/tempo/${proposedTipSha}/tips/tip-1001.md`)) {
        return new Response(
          proposedTipSha === 'proposed-sha-1' ? proposedTip : '# TIP-1001: Revised TIP\n',
        )
      }
      throw new Error(`Unexpected request: ${url}`)
    }

    try {
      const first = await fetchAllTips('expired-token', kv)
      expect(first).toBeUndefined()
      expect(apiRequests).toHaveLength(3)
      expect(apiRequests[0].authorization).toBe('Bearer expired-token')
      expect(apiRequests[1].authorization).toBeNull()
      expect(apiRequests.some(({ url }) => url.includes('per_page=10'))).toBe(true)

      cache.set('tips:pr:1', JSON.stringify({ updatedAt: proposedTipUpdatedAt, row: null }))
      apiRequests.length = 0
      const second = await fetchAllTips('expired-token', kv)
      expect(second?.map((tip) => tip.number)).toEqual(['1000', '1001'])
      expect(apiRequests).toHaveLength(9)
      expect(apiRequests.some(({ url }) => url.includes('/pulls/1/files?per_page=10&page=5'))).toBe(
        true,
      )
      expect(cache.has('tips:pr:v4:1')).toBe(true)

      apiRequests.length = 0
      const unchanged = await fetchAllTips('expired-token', kv)
      expect(unchanged?.map((tip) => tip.number)).toEqual(['1000', '1001'])
      expect(apiRequests).toHaveLength(3)
      expect(
        apiRequests.every(({ url }) => url.includes('/git/trees/') || url.includes('/pulls?')),
      ).toBe(true)

      apiRequests.length = 0
      proposedTipUpdatedAt = '2026-08-02T00:00:00Z'
      expect(await fetchAllTips('expired-token', kv)).toEqual(unchanged)
      expect(apiRequests).toHaveLength(3)

      apiRequests.length = 0
      proposedTipSha = 'proposed-sha-2'
      const third = await fetchAllTips('expired-token', kv)
      expect(third?.map((tip) => tip.number)).toEqual(['1000', '1001'])
      expect(third?.find((tip) => tip.number === '1001')?.content).toBe('# TIP-1001: Revised TIP\n')
      expect(apiRequests).toHaveLength(8)
      expect(apiRequests.some(({ url }) => url.includes('/pulls/1/files?'))).toBe(true)
      expect(apiRequests.some(({ url }) => url.includes('/pulls/2/files?'))).toBe(false)
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  it('retries failed commit fetches and replaces stale branch caches', async () => {
    const originalFetch = globalThis.fetch
    const updatedAt = '2026-10-06T04:31:05Z'
    const oldContent = '# TIP-1134: Previous revision\n'
    const latestContent = '# TIP-1134: Latest revision\n'
    const cache = new Map<string, string>([
      [
        'tips:pr:v3:8141',
        JSON.stringify({
          updatedAt,
          rows: [
            {
              abstract: '',
              authors: '',
              content: oldContent,
              createdAt: '2026-10-06',
              filename: 'tip-1134.md',
              number: '1134',
              prJson: JSON.stringify({ number: 8141 }),
              protocolVersion: '',
              status: 'Draft',
              title: 'Previous revision',
            },
          ],
        }),
      ],
    ])
    const requests: string[] = []
    let fail = true
    const kv = {
      async get(key: string, type?: string) {
        const value = cache.get(key)
        return value ? (type === 'json' ? JSON.parse(value) : value) : null
      },
      async put(key: string, value: string) {
        cache.set(key, value)
      },
    } as unknown as KVNamespace

    globalThis.fetch = async (input) => {
      const url = input instanceof Request ? input.url : input.toString()
      requests.push(url)
      if (url.includes('/git/trees/')) return json({ tree: [] })
      if (url.includes('/pulls?'))
        return json([
          {
            number: 8141,
            title: 'docs(tip-1134): key authorizations',
            body: null,
            html_url: 'https://github.com/tempoxyz/tempo/pull/8141',
            created_at: updatedAt,
            updated_at: updatedAt,
            head: {
              ref: 'tip/1134',
              repo: { full_name: 'tempoxyz/tempo' },
              sha: 'latest-head-sha',
            },
          },
        ])
      if (url.includes('/pulls/8141/files?'))
        return json([{ filename: 'tips/tip-1134.md', status: 'added' }])
      if (url === 'https://raw.githubusercontent.com/tempoxyz/tempo/tip/1134/tips/tip-1134.md')
        return new Response(oldContent)
      if (
        url === 'https://raw.githubusercontent.com/tempoxyz/tempo/latest-head-sha/tips/tip-1134.md'
      )
        return fail ? new Response(null, { status: 503 }) : new Response(latestContent)
      throw new Error(`Unexpected request: ${url}`)
    }

    try {
      expect(await fetchAllTips(undefined, kv)).toEqual([])
      expect(cache.has('tips:pr:v4:8141')).toBe(false)

      fail = false
      const tips = await fetchAllTips(undefined, kv)
      expect(tips?.map((tip) => tip.content)).toEqual([latestContent])
      expect(JSON.parse(cache.get('tips:pr:v4:8141')!).sha).toBe('latest-head-sha')
      expect(requests.some((url) => url.includes('/tip/1134/'))).toBe(false)
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  it('imports every TIP across PR file pages and refreshes single-TIP caches', async () => {
    const originalFetch = globalThis.fetch
    const updatedAt = '2026-09-17T00:00:00Z'
    const cache = new Map<string, string>([
      ['tips:pr:v2:7510', JSON.stringify({ updatedAt, row: { number: '1107' } })],
    ])
    const kv = {
      async get(key: string, type?: string) {
        const value = cache.get(key)
        return value ? (type === 'json' ? JSON.parse(value) : value) : null
      },
      async put(key: string, value: string) {
        cache.set(key, value)
      },
    } as unknown as KVNamespace
    const requests: string[] = []
    globalThis.fetch = async (input) => {
      const url = input instanceof Request ? input.url : input.toString()
      requests.push(url)
      if (url.includes('/git/trees/')) return json({ tree: [] })
      if (url.includes('/pulls?'))
        return json([
          {
            number: 7510,
            title: 'docs: configurable account TIPs',
            body: null,
            html_url: 'https://github.com/tempoxyz/tempo/pull/7510',
            created_at: updatedAt,
            updated_at: updatedAt,
            head: {
              ref: 'tip-cluster',
              repo: { full_name: 'contributor/tempo' },
              sha: 'fork-head-sha',
            },
          },
        ])
      if (url.includes('/files?')) {
        const page = new URL(url).searchParams.get('page')
        return json(
          page === '1'
            ? [
                { filename: 'tips/tip-1107.md', status: 'added' },
                { filename: 'tips/tip-1108.md', status: 'modified' },
                ...Array.from({ length: 8 }, (_, i) => ({
                  filename: `src/${i}.rs`,
                  status: 'modified',
                })),
              ]
            : [
                { filename: 'tips/tip-1109.md', status: 'added' },
                { filename: 'tips/tip-1000.md', status: 'removed' },
              ],
        )
      }
      if (url.startsWith('https://raw.githubusercontent.com/contributor/tempo/fork-head-sha/')) {
        const number = url.match(/tip-(\d+)\.md$/)?.[1]
        return new Response(`# TIP-${number}: Account component\n`)
      }
      throw new Error(`Unexpected request: ${url}`)
    }
    try {
      const tips = await fetchAllTips(undefined, kv)
      expect(tips?.map((tip) => tip.number)).toEqual(['1107', '1108', '1109'])
      expect(tips?.map((tip) => JSON.parse(tip.prJson).number)).toEqual([7510, 7510, 7510])
      expect(JSON.parse(cache.get('tips:pr:v4:7510')!).rows).toHaveLength(3)
      requests.length = 0
      expect(await fetchAllTips(undefined, kv)).toEqual(tips)
      expect(requests).toHaveLength(2)
      expect(
        requests.some((url) => url.includes('/files?') || url.includes('raw.githubusercontent')),
      ).toBe(false)
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  it('stages uncached merged TIPs within the Worker subrequest limit', async () => {
    const originalFetch = globalThis.fetch
    const cache = new Map<string, string>()
    const externalRequests: string[] = []
    const tipPaths = Array.from({ length: 21 }, (_, index) => {
      const number = 1000 + index
      return { path: `tips/tip-${number}.md`, type: 'blob', sha: `sha-${number}` }
    })

    const kv = {
      async get(key: string, type?: string) {
        const value = cache.get(key)
        if (!value) return null
        return type === 'json' ? JSON.parse(value) : value
      },
      async put(key: string, value: string) {
        cache.set(key, value)
      },
    } as unknown as KVNamespace

    globalThis.fetch = async (input, init) => {
      const url = input instanceof Request ? input.url : input.toString()
      externalRequests.push(url)
      const authorization = new Headers(init?.headers).get('Authorization')

      if (url.includes('/git/trees/main?recursive=1')) {
        if (authorization) return new Response(null, { status: 401 })
        return json({ tree: tipPaths })
      }
      if (url.includes('/commits?') && url.includes('page=1')) {
        const lastPageUrl = new URL(url)
        lastPageUrl.searchParams.set('page', '2')
        return new Response(
          JSON.stringify([{ commit: { committer: { date: '2026-02-01T00:00:00Z' } } }]),
          {
            headers: {
              'Content-Type': 'application/json',
              Link: `<${lastPageUrl}>; rel="last"`,
            },
          },
        )
      }
      if (url.includes('/commits?')) {
        return json([{ commit: { committer: { date: '2026-01-01T00:00:00Z' } } }])
      }
      if (url.includes('/pulls?')) return json([])
      if (url.startsWith('https://raw.githubusercontent.com/')) {
        const number = url.match(/tip-(\d+)\.md$/)?.[1]
        return new Response(`# TIP-${number}: TIP ${number}\n`)
      }
      throw new Error(`Unexpected request: ${url}`)
    }

    try {
      const first = await fetchAllTips('expired-token', kv)
      expect(first).toBeUndefined()
      expect(externalRequests).toHaveLength(47)
      expect([...cache.keys()].filter((key) => key.startsWith('tips:merged:'))).toHaveLength(15)

      externalRequests.length = 0
      const second = await fetchAllTips('expired-token', kv)
      expect(second).toBeUndefined()
      expect(externalRequests).toHaveLength(20)
      expect([...cache.keys()].filter((key) => key.startsWith('tips:merged:'))).toHaveLength(21)

      externalRequests.length = 0
      const third = await fetchAllTips('expired-token', kv)
      expect(third).toHaveLength(21)
      expect(externalRequests).toHaveLength(3)
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  it('keeps the oldest duplicate proposal at the canonical number', async () => {
    const originalFetch = globalThis.fetch

    globalThis.fetch = async (input) => {
      const url = input instanceof Request ? input.url : input.toString()

      if (url.includes('/git/trees/main?recursive=1')) return json({ tree: [] })
      if (url.includes('/pulls?')) {
        return json([
          {
            number: 7242,
            title: 'docs(tip-1061): newer proposal',
            body: null,
            html_url: 'https://github.com/tempoxyz/tempo/pull/7242',
            created_at: '2026-08-19T00:00:00Z',
            updated_at: '2026-08-19T00:00:00Z',
            head: { ref: 'tip-1061-docs', repo: { full_name: 'tempoxyz/tempo' }, sha: 'newer-sha' },
          },
          {
            number: 4069,
            title: 'feat(tip-1061): original proposal',
            body: null,
            html_url: 'https://github.com/tempoxyz/tempo/pull/4069',
            created_at: '2026-03-01T00:00:00Z',
            updated_at: '2026-08-19T00:00:00Z',
            head: { ref: 'tip/1061', repo: { full_name: 'tempoxyz/tempo' }, sha: 'original-sha' },
          },
        ])
      }
      if (url.includes('/pulls/7242/files?') || url.includes('/pulls/4069/files?')) {
        return json([{ filename: 'tips/tip-1061.md', status: 'added' }])
      }
      if (url.startsWith('https://raw.githubusercontent.com/')) {
        return new Response('# TIP-1061: Configurable Accounts\n')
      }
      throw new Error(`Unexpected request: ${url}`)
    }

    try {
      const tips = await fetchAllTips()
      expect(tips.map((tip) => [tip.number, JSON.parse(tip.prJson).number])).toEqual([
        ['1061-1', 7242],
        ['1061', 4069],
      ])
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  it('fails the sync instead of dropping proposals when the PR list errors', async () => {
    const originalFetch = globalThis.fetch

    globalThis.fetch = async (input) => {
      const url = input instanceof Request ? input.url : input.toString()

      if (url.includes('/git/trees/main?recursive=1')) return json({ tree: [] })
      if (url.includes('/pulls?')) return new Response(null, { status: 403 })
      throw new Error(`Unexpected request: ${url}`)
    }

    try {
      await expect(fetchAllTips()).rejects.toThrow('GitHub pulls API error: 403')
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  it('keeps cached proposals when a PR inspection fails', async () => {
    const originalFetch = globalThis.fetch
    const cache = new Map<string, string>()
    const kv = {
      async get(key: string, type?: string) {
        const value = cache.get(key)
        if (!value) return null
        return type === 'json' ? JSON.parse(value) : value
      },
      async put(key: string, value: string) {
        cache.set(key, value)
      },
    } as unknown as KVNamespace
    let headSha = 'sha-1'
    let filesFail = false

    globalThis.fetch = async (input) => {
      const url = input instanceof Request ? input.url : input.toString()

      if (url.includes('/git/trees/main?recursive=1')) return json({ tree: [] })
      if (url.includes('/pulls?')) {
        return json([
          {
            number: 8860,
            title: 'docs(tip-1161): access key policy contracts',
            body: null,
            html_url: 'https://github.com/tempoxyz/tempo/pull/8860',
            created_at: '2026-11-01T00:00:00Z',
            head: { ref: 'tip/1161', repo: { full_name: 'tempoxyz/tempo' }, sha: headSha },
          },
        ])
      }
      if (url.includes('/pulls/8860/files?')) {
        if (filesFail) return new Response(null, { status: 403 })
        return json([{ filename: 'tips/tip-1161.md', status: 'added' }])
      }
      if (url.startsWith('https://raw.githubusercontent.com/')) {
        return new Response('# TIP-1161: Access Key Policy Contracts\n')
      }
      throw new Error(`Unexpected request: ${url}`)
    }

    try {
      expect((await fetchAllTips(undefined, kv))?.map((tip) => tip.number)).toEqual(['1161'])
      headSha = 'sha-2'
      filesFail = true
      expect((await fetchAllTips(undefined, kv))?.map((tip) => tip.number)).toEqual(['1161'])

      // A fresh inspection whose cache write fails keeps only the fresh rows.
      headSha = 'sha-3'
      filesFail = false
      kv.put = async () => {
        throw new Error('KV unavailable')
      }
      expect((await fetchAllTips(undefined, kv))?.map((tip) => tip.number)).toEqual(['1161'])
    } finally {
      globalThis.fetch = originalFetch
    }
  })
})
