/** Unified pipeline: remark → rehype with Shiki (JS engine) and KaTeX. */

import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import remarkRehype from 'remark-rehype'
import rehypeKatex from 'rehype-katex'
import rehypeRaw from 'rehype-raw'
import rehypeStringify from 'rehype-stringify'
import { createHighlighter, type Highlighter } from 'shiki'
import { createJavaScriptRegexEngine } from '@shikijs/engine-javascript'
import type { Element, ElementContent, Text } from 'hast'
import { create, RenderError } from 'ondine/compiler/wasm'
// @ts-expect-error wasm import
import all from 'ondine/compiler/wasm/all.wasm'

// Workers reject runtime WebAssembly compilation, so the module is precompiled by the bundler.
const ondine = create({ modules: { all } })

let highlighterPromise: Promise<Highlighter> | null = null
function getHighlighter() {
  if (!highlighterPromise) {
    highlighterPromise = createHighlighter({
      themes: ['github-light'],
      langs: [
        'solidity',
        'typescript',
        'javascript',
        'rust',
        'json',
        'bash',
        'toml',
        'yaml',
        'python',
        'go',
      ],
      engine: createJavaScriptRegexEngine(),
    })
  }
  return highlighterPromise
}

function rehypeShiki(options: render.Options = {}) {
  return async (tree: import('hast').Root) => {
    const highlighter = await getHighlighter()
    const { visit } = await import('unist-util-visit')

    let diagrams = 0
    visit(tree, 'element', (node: Element, index, parent) => {
      if (
        node.tagName !== 'pre' ||
        !node.children[0] ||
        (node.children[0] as Element).tagName !== 'code'
      )
        return

      const codeEl = node.children[0] as Element
      const className = ((codeEl.properties?.className as string[]) ?? []).find((c) =>
        c.startsWith('language-'),
      )
      const lang = className?.replace('language-', '') ?? 'text'
      const code = (codeEl.children[0] as Text)?.value ?? ''

      if (lang.toLowerCase() === 'mermaid') {
        if (parent && typeof index === 'number') {
          ;(parent.children as unknown[])[index] = renderMermaid(
            code,
            `mermaid-${++diagrams}-`,
            options.diagrams,
          )
        }
        return
      }

      const loadedLangs = highlighter.getLoadedLanguages()
      const resolvedLang = loadedLangs.includes(lang) ? lang : 'text'

      const highlighted = highlighter.codeToHtml(code, {
        lang: resolvedLang,
        theme: 'github-light',
      })

      if (parent && typeof index === 'number') {
        ;(parent.children as unknown[])[index] = {
          type: 'raw',
          value: highlighted,
        }
      }
    })
  }
}

function rehypeTipLinks(options: render.Options) {
  return async (tree: import('hast').Root) => {
    const { visit } = await import('unist-util-visit')
    visit(tree, 'element', (node: Element) => {
      if (node.tagName !== 'a' || typeof node.properties.href !== 'string') return
      // Model-written links may only point at a page, a section, or the web.
      if (options.untrusted && !/^(?:https?:|\/|#)/i.test(node.properties.href))
        delete node.properties.href
      else
        node.properties.href = node.properties.href.replace(
          /^(?:\.\/|\/)?tip-(\d+)\.md(?=[?#]|$)/,
          '/$1',
        )
    })
  }
}

// Tempo's diagram style (Arsenal Diagrams): Pilat Book 500 at 14px on the #F5F5F5 canvas, nodes on
// black 4% with black 10% outlines and radius 4, 1px #ADADAD connectors, Violet for the focus.
// Set on the SVG itself so the zoom view keeps it.
const tempoDiagram = [
  '--ondine-bg:#f5f5f5',
  '--ondine-fg:#000',
  '--ondine-muted:rgb(0 0 0/56%)',
  '--ondine-line:#adadad',
  '--ondine-surface:#ebebeb',
  '--ondine-surface-alt:rgb(126 89 228/8%)',
  '--ondine-border:#dddddd',
  '--ondine-accent:#7e59e4',
  '--ondine-stroke:1px',
  '--ondine-radius:4px',
  "--ondine-font:'Pilat',ui-sans-serif,system-ui,sans-serif",
].join(';')

function renderMermaid(
  source: string,
  idPrefix: string,
  style?: render.Options['diagrams'],
): ElementContent | { type: 'raw'; value: string } {
  try {
    let { svg } = ondine.render(source, {
      idPrefix,
      ...(style === 'tempo' && { fontSize: 14, padding: 0 }),
    })
    if (style === 'tempo')
      svg = svg.replace(/^(<svg[^>]*? style=")([^"]*)/, `$1${tempoDiagram};$2;font-weight:500`)
    return {
      type: 'raw',
      value: `<div class="mermaid-rendered${style === 'tempo' ? ' mermaid-tempo' : ''}" title="Click to expand">${svg}</div>`,
    }
  } catch (error) {
    if (!(error instanceof RenderError)) throw error
    console.warn('[mermaid] render failed:', error.message)
    return {
      type: 'element',
      tagName: 'pre',
      properties: { className: ['mermaid', 'mermaid-error'] },
      children: [{ type: 'text', value: source }],
    }
  }
}

function rehypeHeadingIds() {
  return async (tree: import('hast').Root) => {
    const { visit } = await import('unist-util-visit')
    const seen = new Map<string, number>()
    visit(tree, 'element', (node: Element) => {
      if (!/^h[1-6]$/.test(node.tagName)) return
      const text = getTextContent(node)
      const base = text
        .toLowerCase()
        .replace(/[^\w\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-+|-+$/g, '')
      if (!base) return
      const count = seen.get(base) ?? 0
      const id = count === 0 ? base : `${base}-${count}`
      seen.set(base, count + 1)
      node.properties = node.properties ?? {}
      node.properties.id = id
      node.properties.className = [
        ...((node.properties.className as string[]) ?? []),
        'heading-anchor',
      ]
      node.children = [
        {
          type: 'element',
          tagName: 'a',
          properties: {
            href: `#${id}`,
            className: ['heading-link'],
            'aria-label': `Link to ${text}`,
          },
          children: node.children,
        },
      ]
    })
  }
}

function getTextContent(node: Element): string {
  let text = ''
  for (const child of node.children) {
    if (child.type === 'text') text += (child as Text).value
    else if (child.type === 'element') text += getTextContent(child as Element)
  }
  return text
}

function isMathExpression(code: string): boolean {
  if (!code.includes('×')) return false
  if (/[{};]|==|!=|=>|->|&&|\|\||\./.test(code)) return false
  if (!/\d/.test(code)) return false
  return true
}

function codeToLatex(code: string): string {
  return code
    .replace(/[a-zA-Z_][a-zA-Z0-9_]*/g, (w) => {
      return `\\text{${w.replace(/_/g, '\\_')}}`
    })
    .replace(/×/g, ' \\times ')
    .replace(/(\d+)\^(-?\d+)/g, '$1^{$2}')
    .replace(/(\d),(\d)/g, '$1{,}$2')
}

function preprocess(md: string): string {
  return md
    .replace(/(^|[^\\`])\$(\d)/gm, (_m, pre, digit) => `${pre}\\$${digit}`)
    .replace(/`([^`]+)`|(?<![$\d])(\d+)\^(-?\d+)(?![\d}`])/g, (match, code, base, exp) => {
      if (code !== undefined) {
        if (isMathExpression(code)) return `$${codeToLatex(code)}$`
        return match
      }
      return `$${base}^{${exp}}$`
    })
}

/** Render markdown to HTML. */
export async function render(markdown: string, options: render.Options = {}): Promise<string> {
  const processed = preprocess(markdown)

  const result = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkMath, { singleDollarTextMath: true })
    // Untrusted Markdown drops its raw HTML. The diagrams and code that the plugins below emit stay.
    .use(remarkRehype, { allowDangerousHtml: !options.untrusted })
    .use(rehypeKatex)
    .use(rehypeShiki, options)
    .use(rehypeHeadingIds)
    .use(rehypeRaw)
    .use(rehypeTipLinks, options)
    .use(rehypeStringify)
    .process(processed)

  return String(result)
}

export declare namespace render {
  type Options = {
    /** Whether the Markdown comes from a model, so its raw HTML and script links are dropped. */
    untrusted?: boolean | undefined
    /** The diagram style: the site's monochrome default, or Tempo's. */
    diagrams?: 'default' | 'tempo' | undefined
  }
}
