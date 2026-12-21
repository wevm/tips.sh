import { useEffect } from 'react'
import { openZoom } from './Zoom'

/**
 * Opens a rendered diagram in the zoom viewer. A click anywhere on the box
 * opens it, and so does its hidden button (Enter or Space), which takes
 * focus back when the viewer closes.
 */
export function Mermaid({ targetSelector }: { targetSelector: string }) {
  useEffect(() => {
    const root = document.querySelector(targetSelector)
    if (!root) return

    const onClick = (event: Event) => {
      const target = event.target as Element | null
      const diagram = target?.closest?.<HTMLElement>('.mermaid-rendered')
      const svg = diagram?.querySelector('svg')
      if (!diagram || !svg) return
      // Keyboard users go back to the button; a press goes back to the box,
      // which takes focus without a ring.
      const button = target?.closest?.<HTMLElement>('.mermaid-expand')
      openZoom({ kind: 'svg', svg: svg.outerHTML, returnFocus: button ?? diagram })
    }

    root.addEventListener('click', onClick)
    return () => root.removeEventListener('click', onClick)
  }, [targetSelector])

  return null
}
