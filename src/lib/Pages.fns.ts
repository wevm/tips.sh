/** Server functions for the AI-written topic pages. */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import * as Pages from './Pages'

const topic = z.string().trim().min(1).max(80)

/** The saved page for a topic, whether it still matches its sources, and the TIPs it draws on. */
export const get = createServerFn({ method: 'POST' })
  .inputValidator(topic)
  .handler(async ({ data }) => {
    const { env } = await import('cloudflare:workers')
    const { found, page, fresh } = await Pages.read(env.DB, data)
    return { page, fresh, found: found.length }
  })

/** Writes the page for a topic, or returns the saved one while it still matches its sources. */
export const write = createServerFn({ method: 'POST' })
  .inputValidator(topic)
  .handler(async ({ data }) => {
    const { env } = await import('cloudflare:workers')
    return Pages.write(env, data)
  })
