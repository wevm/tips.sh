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
      '![Flow](./assets/flow.png)',
      '',
      '[spec]: ../docs/spec.md',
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
      '![Flow](https://raw.githubusercontent.com/tempoxyz/tempo/main/tips/assets/flow.png)',
      '',
      '[spec]: https://github.com/tempoxyz/tempo/blob/main/docs/spec.md',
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
})
