/** Server function for full-text search over TIPs using D1 FTS5. */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import * as Search from './Search'

/** Search TIPs with FTS5, supporting exact number shortcuts and prefix matching. */
export const query = createServerFn({ method: 'POST' })
  .inputValidator(z.string())
  .handler(async ({ data: q }) => {
    const { env } = await import('cloudflare:workers')
    return Search.run(env.DB, q)
  })
