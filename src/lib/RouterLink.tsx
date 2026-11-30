import { Link } from '@tanstack/react-router'
import type { ComponentPropsWithRef } from 'react'

/**
 * The anchor DS Marketing's parts render their links through (`render`): a
 * path on this site routes in place, and any other address is a plain link.
 */
export function RouterLink({ href = '', ...props }: ComponentPropsWithRef<'a'>) {
  if (href.startsWith('/') && !href.startsWith('//')) return <Link to={href} {...props} />
  return <a href={href} {...props} />
}
