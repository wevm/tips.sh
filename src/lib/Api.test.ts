import { describe, expect, it } from 'vite-plus/test'
import * as Api from './Api'

const baseUrl = 'https://tips.sh'

function row(overrides: Partial<Api.Row>): Api.Row {
  return {
    number: '1107',
    title: 'Configurable Accounts',
    authors: 'Tanishk Goyal (@legion2002), Jake Moxey (@jxom)',
    status: 'Mainnet',
    abstract: 'First paragraph.\n\nSecond paragraph.',
    content: [
      '---',
      'id: TIP-1107',
      'title: Configurable Accounts',
      'description: Accounts whose owners can change.',
      'status: Mainnet',
      'related: TIP-1113, TIP-1111',
      'protocolVersion: T14',
      '---',
      '',
      '# TIP-1107: Configurable Accounts',
      '',
      'See [TIP-1111](./tip-1111.md#mechanics) and [the verifier](verify/src/Account.sol).',
      '',
      '![Flow](./assets/flow.png) and ![Diagram][diagram]',
      '',
      '[spec]: ../docs/spec.md',
      '[diagram]: ./assets/diagram.png',
      '',
      '<a href="tip-1113.md">Migration</a> and [Ethereum](https://ethereum.org) and [up](#abstract).',
      '',
      '```md',
      '[Example](./tip-1111.md)',
      '```',
    ].join('\n'),
    filename: 'tip-1107.md',
    protocol_version: '',
    pr_json: '',
    created_at: '2026-10-01',
    ...overrides,
  }
}

const revision = row({
  number: '1107-1',
  status: 'Draft',
  pr_json: JSON.stringify({
    number: 9001,
    url: 'https://github.com/tempoxyz/tempo/pull/9001',
    branch: 'tip-1107-v2',
  }),
})

describe('detail', () => {
  it('returns frontmatter fields, the source, and the other versions', () => {
    const merged = row({})
    const { markdown: _, ...tip } = Api.detail(merged, { baseUrl, versions: [merged, revision] })

    expect(tip).toEqual({
      id: '1107',
      number: 1107,
      revision: null,
      title: 'Configurable Accounts',
      description: 'Accounts whose owners can change.',
      status: 'Mainnet',
      protocolVersion: 'T14',
      authors: 'Tanishk Goyal (@legion2002), Jake Moxey (@jxom)',
      related: ['TIP-1113', 'TIP-1111'],
      createdAt: '2026-10-01',
      url: 'https://tips.sh/1107',
      source: {
        type: 'main',
        url: 'https://github.com/tempoxyz/tempo/blob/main/tips/tip-1107.md',
      },
      versions: [
        expect.objectContaining({
          id: '1107-1',
          number: 1107,
          revision: 1,
          status: 'Draft',
          source: {
            type: 'pull',
            number: 9001,
            url: 'https://github.com/tempoxyz/tempo/pull/9001',
            branch: 'tip-1107-v2',
            repository: 'tempoxyz/tempo',
          },
        }),
      ],
    })
  })

  it('makes relative links absolute and leaves code, anchors, and external links alone', () => {
    const { markdown } = Api.detail(row({}), { baseUrl, versions: [] })

    expect(markdown.split('\n')).toEqual([
      'See [TIP-1111](https://tips.sh/1111#mechanics) and [the verifier](https://github.com/tempoxyz/tempo/blob/main/tips/verify/src/Account.sol).',
      '',
      '![Flow](https://raw.githubusercontent.com/tempoxyz/tempo/main/tips/assets/flow.png) and ![Diagram][diagram]',
      '',
      '[spec]: https://github.com/tempoxyz/tempo/blob/main/docs/spec.md',
      '[diagram]: https://raw.githubusercontent.com/tempoxyz/tempo/main/tips/assets/diagram.png',
      '',
      '<a href="https://tips.sh/1113">Migration</a> and [Ethereum](https://ethereum.org) and [up](#abstract).',
      '',
      '```md',
      '[Example](./tip-1111.md)',
      '```',
    ])
  })

  it('resolves files of a revision against its pull request branch', () => {
    const { markdown } = Api.detail(revision, { baseUrl, versions: [] })

    expect(markdown).toContain(
      '[the verifier](https://github.com/tempoxyz/tempo/blob/tip-1107-v2/tips/verify/src/Account.sol)',
    )
  })

  it('resolves files and images of a fork revision against the fork', () => {
    const fork = row({
      number: '1107-2',
      pr_json: JSON.stringify({
        number: 9002,
        url: 'https://github.com/tempoxyz/tempo/pull/9002',
        branch: 'main',
        repo: 'alice/tempo',
      }),
    })

    const tip = Api.detail(fork, { baseUrl, versions: [] })

    expect(tip.source).toEqual({
      type: 'pull',
      number: 9002,
      url: 'https://github.com/tempoxyz/tempo/pull/9002',
      branch: 'main',
      repository: 'alice/tempo',
    })
    expect(tip.markdown).toContain(
      '[the verifier](https://github.com/alice/tempo/blob/main/tips/verify/src/Account.sol)',
    )
    expect(tip.markdown).toContain(
      '![Flow](https://raw.githubusercontent.com/alice/tempo/main/tips/assets/flow.png)',
    )
  })
})

describe('handle', () => {
  // Answers the API's two queries from rows in memory: the full list, and one number with its revisions.
  function db(rows: Api.Row[]) {
    return {
      prepare(sql: string) {
        const statement = {
          bindings: [] as string[],
          bind(...values: string[]) {
            statement.bindings = values
            return statement
          },
          async all() {
            const [base, prefix] = statement.bindings
            if (!base) return { results: rows }
            return {
              results: rows.filter(
                (entry) =>
                  entry.number === base || entry.number.startsWith(prefix!.replace('%', '')),
              ),
            }
          },
        }
        if (!sql.startsWith('SELECT')) throw new Error(`Unexpected query: ${sql}`)
        return statement
      },
    } as unknown as D1Database
  }

  it('finds numeric TIPs with or without the tip- prefix, and slugs that start with tip-', async () => {
    const rows = [row({}), row({ number: 'tip-index', title: 'TIP Index' })]

    const ids = await Promise.all(
      ['1107', 'tip-1107', 'TIP-1107', 'tip-index', 'index'].map(async (id) => {
        const response = await Api.handle(new Request(`https://tips.sh/api/tips/${id}`), {
          baseUrl,
          db: db(rows),
        })
        return response?.status === 200
          ? ((await response.json()) as Api.Detail).id
          : response?.status
      }),
    )

    expect(ids).toEqual(['1107', '1107', '1107', 'tip-index', 404])
  })
})
