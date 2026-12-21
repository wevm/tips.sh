import { describe, expect, it } from 'vite-plus/test'
import { render } from './Markdown'

describe('render', () => {
  it('rewrites TIP file links to numeric routes and preserves fragments and queries', async () => {
    const html = await render(
      [
        '[Multisig](./tip-1114.md)',
        '[Commitments](tip-1108.md#account-leaf-storage)',
        '[Updates](/tip-1109.md?view=full#specification)',
        '<a href="./tip-1110.md">Recovery</a>',
      ].join('\n'),
    )
    expect(html).toContain('href="/1114"')
    expect(html).toContain('href="/1108#account-leaf-storage"')
    expect(html).toContain('href="/1109?view=full#specification"')
    expect(html).toContain('href="/1110"')
  })

  it('preserves external links, other files, and code examples', async () => {
    const html = await render(
      [
        '[External](https://example.com/tip-1114.md)',
        '[Other](./readme.md)',
        '[Archive](./tip-1114.md.backup)',
        '`[Example](./tip-1114.md)`',
      ].join('\n'),
    )
    expect(html).toContain('href="https://example.com/tip-1114.md"')
    expect(html).toContain('href="./readme.md"')
    expect(html).toContain('href="./tip-1114.md.backup"')
    expect(html).toContain('<code>[Example](./tip-1114.md)</code>')
  })

  it('renders exponents in inline math expressions without splitting digits', async () => {
    const html = await render('`2 × 10^10`')

    expect(html).toContain(
      '<annotation encoding="application/x-tex">2  \\times  10^{10}</annotation>',
    )
    expect(html).not.toContain('$10^{1}$0')
  })

  it('does not rewrite exponents inside non-math inline code', async () => {
    const html = await render('`1.2 × 10^10` and `10^-18`')

    expect(html).toContain('<code>1.2 × 10^10</code>')
    expect(html).toContain('<code>10^-18</code>')
  })

  it('renders bare exponents without partial matches', async () => {
    const html = await render('10^10 and 10^-18')

    expect(html).toContain('<annotation encoding="application/x-tex">10^{10}</annotation>')
    expect(html).toContain('<annotation encoding="application/x-tex">10^{-18}</annotation>')
  })

  it('compiles mermaid fences to inline SVG', async () => {
    const html = await render('```mermaid\nflowchart LR\n  A --> B\n```')

    expect(html).toContain(
      '<div class="mermaid-rendered" tabindex="-1" title="Click to expand"><button type="button" class="sr-only mermaid-expand" aria-label="Expand diagram"></button><svg',
    )
    expect(html).toContain('ondine-flowchart')
  })

  it('parses a heading on the line after a lone <br>', async () => {
    const html = await render('Text\n\n<br>\n## Alternatives Considered\n\nMore')

    expect(html).toContain('<h2 id="alternatives-considered"')
    expect(html).not.toContain('## Alternatives Considered')
  })

  it('leaves <br> lines inside fenced code alone', async () => {
    const html = await render('```html\n<br>\n## Not a heading\n```')
    const code = html.replace(/<[^>]+>/g, '').replace(/&#x3C;/g, '<')

    expect(code).toContain('<br>\n## Not a heading')
  })

  it('turns the text’s own # headings into parts, a level above the sections under them', async () => {
    const html = await render(
      '## Abstract\n\nText\n\n# Specification\n\n## Interfaces\n\nMore\n\n### Events\n\nEnd',
    )

    expect(html).not.toContain('<h1')
    expect(html).toMatch(/<h2 data-part="" id="specification"/)
    expect(html).toMatch(/<h2 id="abstract"(?![^>]*aria-level)/)
    expect(html).toMatch(/<h2 aria-level="3" id="interfaces"/)
    expect(html).toMatch(/<h3 aria-level="4" id="events"/)
  })

  it('never skips a heading level under a part', async () => {
    const html = await render('# Testing\n\n### Coverage\n\nText\n\n#### Cases\n\nMore')

    expect(html).toMatch(/<h3 id="coverage"/)
    expect(html).toMatch(/<h4 id="cases"/)
    expect(html).not.toContain('aria-level')
  })

  it('keeps TIP references whole outside code', async () => {
    const html = await render('See TIP-20 and TIP-1016-1, but not `TIP-1000`.')

    expect(html).toContain('<span class="tip-ref">TIP-20</span>')
    expect(html).toContain('<span class="tip-ref">TIP-1016-1</span>')
    expect(html).toContain('<code>TIP-1000</code>')
  })

  it('names table regions by their headers and marks cells of running words', async () => {
    const html = await render(
      '| Name | Description |\n| --- | --- |\n| `a` | A cell with well over twenty-four characters |',
    )

    expect(html).toContain('data-article-table="" role="group" aria-label="Table: Name, Description" tabindex="0"')
    expect(html).toMatch(/<td data-wrap="">A cell with well over/)
    expect(html).not.toMatch(/<td data-wrap=""><code>a<\/code>/)
  })

  it('gives code in cells of running words joints to break at', async () => {
    const html = await render(
      '| Check |\n| --- |\n| Weight at least `cancel_threshold`, set by `Capability.PausePortal` through `verifyConfigurableAccount`, never `_confirm`, `claimRefund` or `1.5` |',
    )

    expect(html).toContain('<code>cancel_<wbr>threshold</code>')
    expect(html).toContain('<code>Capability.<wbr>PausePortal</code>')
    expect(html).toContain('<code>verify<wbr>Configurable<wbr>Account</code>')
    expect(html).toContain('<code>_confirm</code>')
    expect(html).toContain('<code>claimRefund</code>')
    expect(html).toContain('<code>1.5</code>')
  })

  it('pairs the words of short labels and headers', async () => {
    const html = await render(
      '| Actor role | Value |\n| --- | --- |\n| Node operator | `set_fee` and more |\n| Any caller of | 0x01 |',
    )

    expect(html).toContain('<th><span class="pair">Actor role</span></th>')
    expect(html).toContain('<th>Value</th>')
    expect(html).toContain('<td><span class="pair">Node operator</span></td>')
    expect(html).toContain('<td><code>set_fee</code> <span class="pair">and more</span></td>')
    expect(html).toContain('<td><span class="pair">Any caller</span> of</td>')
    expect(html).toContain('<td>0x01</td>')
  })

  it('wraps code in a box and names its scroller', async () => {
    const html = await render('```rust\nfn main() {}\n```')

    expect(html).toContain('<div class="code-block"><pre class="shiki css-variables"')
    expect(html).toMatch(/<pre[^>]*role="group"[^>]*aria-label="Code"/)
  })

  it('keeps the source of invalid mermaid fences', async () => {
    const html = await render('```mermaid\nflowchart LR\n  A -->\n```')

    expect(html).toContain('<pre class="mermaid mermaid-error">flowchart LR\n  A -->\n</pre>')
  })
})
