/**
 * The few parts this site needs that DS Marketing doesn't ship, built from
 * its tokens with its `style()`: the page container, a TIP's facts and the
 * index's search field.
 */
import { SearchIcon } from '@tempoxyz/ds/arsenal/icons'
import { Field, style } from '@tempoxyz/ds/marketing'
import { useEffect, useRef, type ComponentPropsWithRef, type ReactNode } from 'react'

namespace styles {
  // The page margins and the 2560px cap, as a DS Section holds them, with the
  // footer's space under the page.
  export const page = style(
    {
      boxSizing: 'border-box',
      marginInline: 'auto',
      maxWidth: '2560',
      paddingBlockEnd: 'section.xl',
      paddingInline: 'page.margin',
    },
    { id: 'tips/page' },
  )

  // ArticleHero.Meta's labelled form: Body B2 pairs 24 apart, wrapping 8 apart.
  export const facts = style(
    {
      columnGap: '24',
      display: 'flex',
      flexWrap: 'wrap',
      margin: '0',
      rowGap: '8',
      typography: 'body.b2',
    },
    { id: 'tips/facts' },
  )

  // A label and its value 8 apart, on one baseline.
  export const pair = style(
    { alignItems: 'baseline', display: 'flex', gap: '8' },
    { id: 'tips/facts-pair' },
  )

  // Black at 56%, which holds 4.5:1 on the page.
  export const label = style({ color: 'content.secondary' }, { id: 'tips/facts-label' })

  export const value = style({ margin: '0' }, { id: 'tips/facts-value' })

  // The source links, 16 apart.
  export const links = style(
    { columnGap: '16', display: 'flex', flexWrap: 'wrap', rowGap: '8' },
    { id: 'tips/facts-links' },
  )
}

/** The page: DS margins and cap around a route's content. */
export function Page(props: ComponentPropsWithRef<'main'>) {
  return <main id="content" {...styles.page()} {...props} />
}

/** A TIP's facts in the hero's meta row, as labelled pairs, in the form of ArticleHero.Meta. */
export function TipFacts({ facts }: { facts: { label: string; value: ReactNode }[] }) {
  return (
    <dl aria-label="Proposal details" {...styles.facts()}>
      {facts.map((fact) => (
        <div key={fact.label} {...styles.pair()}>
          <dt {...styles.label()}>{fact.label}</dt>
          <dd {...styles.value()}>{fact.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Links set side by side in a fact. */
export function TipFactLinks({ children }: { children: ReactNode }) {
  return <span {...styles.links()}>{children}</span>
}

/**
 * The index's search: a DS Field with the search glyph. `/` focuses it from
 * anywhere on the page, and Escape clears it.
 */
export function SearchField({
  value,
  onChange,
  controls,
}: {
  value: string
  onChange: (value: string) => void
  controls: string
}) {
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement
      if (event.key === '/' && !event.metaKey && !event.ctrlKey) {
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return
        event.preventDefault()
        input.current?.focus()
      }
      if (event.key === 'Escape' && target === input.current) {
        onChange('')
        input.current?.blur()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onChange])

  return (
    <search>
      <Field.Root name="q">
        <Field.Label>Search</Field.Label>
        <Field.Control
          ref={input}
          type="search"
          value={value}
          onValueChange={(next) => onChange(String(next))}
          placeholder="Search TIPs"
          aria-controls={controls}
          aria-keyshortcuts="/"
          autoComplete="off"
          spellCheck={false}
          slotStart={<SearchIcon />}
        />
      </Field.Root>
    </search>
  )
}
