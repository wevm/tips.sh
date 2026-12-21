import { createStartHandler, defaultStreamHandler } from '@tanstack/react-start/server'
import { ImageResponse } from 'takumi-js/response'
import wasmModule, { initSync, Renderer } from 'takumi-js/wasm'
import * as Api from './lib/Api'
import * as Config from './lib/Config'
import { OgCard, OgIndex } from './lib/Og'
// @ts-expect-error bytes import
import pilatBook from '../public/fonts/pilat/Pilat-Book.woff2?bytes'
// @ts-expect-error bytes import
import tempoMono from '../public/fonts/tempo-jetbrains-mono/TempoJetBrainsMono-Regular.woff2?bytes'

initSync(wasmModule)
const renderer = new Renderer({
  fonts: [
    { name: 'Pilat', data: pilatBook, weight: 500, style: 'normal' },
    { name: 'Tempo JetBrains Mono', data: tempoMono, weight: 400, style: 'normal' },
  ],
})

const handler = createStartHandler(defaultStreamHandler)

export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url)

    const api = await Api.handle(request, { baseUrl: Config.baseUrl, db: env.DB })
    if (api) return api

    // /og/index.png → index OG image
    if (url.pathname === '/og/index.png') {
      return new ImageResponse(<OgIndex />, {
        width: 1200,
        height: 630,
        renderer,
        headers: {
          'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800',
        },
      })
    }

    // /og/:number.png → dynamic OG image
    const ogMatch = url.pathname.match(/^\/og\/(.+)\.png$/)
    if (ogMatch) {
      const tipNumber = ogMatch[1]
      const row = await env.DB.prepare('SELECT number, title FROM tips WHERE number = ?')
        .bind(tipNumber)
        .first<{
          number: string
          title: string
        }>()
      if (!row) return new Response('Not found', { status: 404 })

      return new ImageResponse(<OgCard number={row.number} title={row.title} />, {
        width: 1200,
        height: 630,
        renderer,
        headers: {
          'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800',
        },
      })
    }

    if (url.pathname === '/sitemap.xml' && request.method === 'GET') {
      const rows = await env.DB.prepare(
        "SELECT number FROM tips WHERE pr_json = '' OR pr_json IS NULL",
      ).all<{
        number: string
      }>()
      const urls = rows.results
        .map((r) => `<url><loc>${Config.baseUrl}/${r.number}</loc></url>`)
        .join('')
      const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${Config.baseUrl}/</loc></url>
  ${urls}
</urlset>`
      return new Response(sitemap, {
        headers: {
          'Content-Type': 'application/xml',
          'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800',
        },
      })
    }

    const response = await handler(request)
    if (request.method === 'GET' && response.status === 200) {
      const headers = new Headers(response.headers)
      headers.set('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400')
      return new Response(response.body, { status: response.status, headers })
    }
    return response
  },

  async scheduled(_controller: ScheduledController, _env: Env, ctx: ExecutionContext) {
    const { trySync } = await import('./lib/Sync')
    ctx.waitUntil(trySync())
  },
} satisfies ExportedHandler<Env>
