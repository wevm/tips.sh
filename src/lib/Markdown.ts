/** Unified pipeline: remark → rehype with Shiki (JS engine) and KaTeX. */

import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import remarkRehype from 'remark-rehype'
import rehypeKatex from 'rehype-katex'
import rehypeRaw from 'rehype-raw'
import rehypeStringify from 'rehype-stringify'
import { createCssVariablesTheme, createHighlighter, type Highlighter } from 'shiki'
import { createJavaScriptRegexEngine } from '@shikijs/engine-javascript'
import type { Element, ElementContent, Text } from 'hast'
import { create, RenderError } from 'ondine/compiler/wasm'
// @ts-expect-error wasm import
import all from 'ondine/compiler/wasm/all.wasm'

// Workers reject runtime WebAssembly compilation, so the module is precompiled by the bundler.
const ondine = create({ modules: { all } })

// Token colors come from CSS variables, so the stylesheet sets the palette.
const codeTheme = createCssVariablesTheme({
  name: 'css-variables',
  variablePrefix: '--shiki-',
  variableDefaults: {},
  fontStyle: true,
})

let highlighterPromise: Promise<Highlighter> | null = null
function getHighlighter() {
  if (!highlighterPromise) {
    highlighterPromise = createHighlighter({
      themes: [codeTheme],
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

function rehypeShiki() {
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
          ;(parent.children as unknown[])[index] = renderMermaid(code, `mermaid-${++diagrams}-`)
        }
        return
      }

      const loadedLangs = highlighter.getLoadedLanguages()
      const resolvedLang = loadedLangs.includes(lang) ? lang : 'text'

      const highlighted = highlighter.codeToHtml(code, {
        lang: resolvedLang,
        theme: 'css-variables',
        transformers: [
          {
            // A named group, so the scroller Shiki makes focusable says what it is.
            pre(node) {
              node.properties.role = 'group'
              node.properties['aria-label'] = 'Code'
            },
          },
        ],
      })

      // The box draws on the wrapper, so the pre can scroll inside it.
      if (parent && typeof index === 'number') {
        ;(parent.children as unknown[])[index] = {
          type: 'raw',
          value: `<div class="code-block">${highlighted}</div>`,
        }
      }
    })
  }
}

/**
 * The text's own top level (`#` Specification, Invariants) becomes a part:
 * an h2 marked data-part, so the page keeps one h1. For assistive tech, the
 * headings in a part read from level 3 down, counted from the part's
 * shallowest heading, so no level is skipped. Their tags stay as written.
 */
function rehypeParts() {
  return async (tree: import('hast').Root) => {
    const parts: Element[][] = []
    for (const node of tree.children) {
      if (node.type !== 'element') continue
      if (node.tagName === 'h1') {
        node.tagName = 'h2'
        node.properties = { ...node.properties, dataPart: '' }
        parts.push([])
        continue
      }
      if (parts.length && /^h[2-6]$/.test(node.tagName)) parts[parts.length - 1].push(node)
    }
    for (const headings of parts) {
      const levels = headings.map((h) => Number(h.tagName[1]))
      const top = Math.min(...levels)
      headings.forEach((heading, i) => {
        const level = Math.min(6, 3 + levels[i] - top)
        if (level !== levels[i]) heading.properties = { ...heading.properties, ariaLevel: level }
      })
    }
  }
}

const tipReference = /TIP-\d+(?:-\d+)?/g
const hasTipReference = /TIP-\d/
const keepAsWritten = new Set(['code', 'pre', 'svg', 'kbd', 'samp', 'script', 'style'])

/** Keeps each TIP reference (TIP-20, TIP-1016-1) on one line. The text is unchanged, so highlight offsets hold. */
function rehypeTipReferences() {
  return async (tree: import('hast').Root) => {
    const walk = (node: import('hast').Root | Element) => {
      const children: ElementContent[] = []
      for (const child of node.children as ElementContent[]) {
        if (child.type === 'element') {
          const className = (child.properties?.className as string[] | undefined) ?? []
          const skip =
            keepAsWritten.has(child.tagName) ||
            className.includes('katex') ||
            className.includes('tip-ref')
          if (!skip) walk(child)
          children.push(child)
          continue
        }
        if (child.type !== 'text' || !hasTipReference.test(child.value)) {
          children.push(child)
          continue
        }
        let last = 0
        for (const match of child.value.matchAll(tipReference)) {
          const start = match.index ?? 0
          if (start > last) children.push({ type: 'text', value: child.value.slice(last, start) })
          children.push({
            type: 'element',
            tagName: 'span',
            properties: { className: ['tip-ref'] },
            children: [{ type: 'text', value: match[0] }],
          })
          last = start + match[0].length
        }
        if (last < child.value.length)
          children.push({ type: 'text', value: child.value.slice(last) })
      }
      node.children = children as typeof node.children
    }
    walk(tree)
  }
}

function rehypeTipLinks() {
  return async (tree: import('hast').Root) => {
    const { visit } = await import('unist-util-visit')
    visit(tree, 'element', (node: Element) => {
      if (node.tagName !== 'a' || typeof node.properties.href !== 'string') return
      node.properties.href = node.properties.href.replace(
        /^(?:\.\/|\/)?tip-(\d+)\.md(?=[?#]|$)/,
        '/$1',
      )
    })
  }
}

/** Text of an element, leaving out what sits inside code when `skipCode` is set. */
function textOf(node: Element, skipCode = false): string {
  let text = ''
  for (const child of node.children) {
    if (child.type === 'text') text += (child as Text).value
    else if (child.type === 'element') {
      if (skipCode && (child as Element).tagName === 'code') continue
      text += textOf(child as Element, skipCode)
    }
  }
  return text
}

/**
 * Wraps each table in a region that scrolls sideways and takes keyboard
 * focus, named by its header cells. A cell of running words (24 characters
 * or more outside code) is marked, so the table can let it wrap.
 */
function rehypeTableScroll() {
  return async (tree: import('hast').Root) => {
    const { visit, SKIP } = await import('unist-util-visit')
    visit(tree, 'element', (node: Element, index, parent) => {
      if (node.tagName !== 'table' || !parent || typeof index !== 'number') return
      const headers: string[] = []
      visit(node, 'element', (cell: Element) => {
        if (cell.tagName === 'th') {
          const text = textOf(cell).replace(/\s+/g, ' ').trim()
          if (text) headers.push(text)
        } else if (cell.tagName === 'td' && textOf(cell, true).trim().length >= 24) {
          cell.properties = { ...cell.properties, dataWrap: '' }
        }
      })
      ;(parent.children as ElementContent[])[index] = {
        type: 'element',
        tagName: 'div',
        properties: {
          className: ['table-scroll'],
          role: 'region',
          ariaLabel: headers.length ? `Table: ${headers.join(', ')}` : 'Table',
          tabIndex: 0,
        },
        children: [node],
      }
      return SKIP
    })
  }
}

function renderMermaid(
  source: string,
  idPrefix: string,
): ElementContent | { type: 'raw'; value: string } {
  try {
    const { svg } = ondine.render(source, { idPrefix })
    return {
      type: 'raw',
      value: `<div class="mermaid-rendered" tabindex="-1" title="Click to expand"><button type="button" class="sr-only mermaid-expand" aria-label="Expand diagram"></button>${svg}</div>`,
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

/**
 * A line holding only `<br>` opens a raw HTML block, which swallows the next
 * line (a heading, say) until a blank line. Give each such line a blank line
 * after it, outside fenced code.
 */
function separateBreaks(md: string): string {
  const lines = md.split('\n')
  const out: string[] = []
  let fence: { char: string; length: number } | null = null
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})/)
    if (marker) {
      const char = marker[1][0]
      const length = marker[1].length
      if (!fence) fence = { char, length }
      else if (char === fence.char && length >= fence.length && !line.trim().slice(length))
        fence = null
    }
    out.push(line)
    if (!fence && /^ {0,3}<br\s*\/?>\s*$/i.test(line) && lines[i + 1]?.trim()) out.push('')
  }
  return out.join('\n')
}

function preprocess(md: string): string {
  return separateBreaks(md)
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
export async function render(markdown: string): Promise<string> {
  const processed = preprocess(markdown)

  const result = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkMath, { singleDollarTextMath: true })
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeKatex)
    .use(rehypeShiki)
    .use(rehypeRaw)
    .use(rehypeParts)
    .use(rehypeHeadingIds)
    .use(rehypeTipLinks)
    .use(rehypeTipReferences)
    .use(rehypeTableScroll)
    .use(rehypeStringify)
    .process(processed)

  return String(result)
}
