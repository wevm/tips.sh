import { HeadContent, Link, Outlet, Scripts, createRootRoute } from '@tanstack/react-router'
import { NuqsAdapter } from 'nuqs/adapters/tanstack-router'
import { lazy, Suspense } from 'react'

import { ArrowUpRight, Wordmark } from '#/lib/Brand'
import appCss from '../styles.css?url'

const DevTools = import.meta.env.DEV
  ? lazy(() =>
      import('@tanstack/react-devtools').then((mod) =>
        import('@tanstack/react-router-devtools').then((routerMod) => ({
          default: () => (
            <mod.TanStackDevtools
              config={{ position: 'bottom-right' }}
              plugins={[
                {
                  name: 'Tanstack Router',
                  render: <routerMod.TanStackRouterDevtoolsPanel />,
                },
              ]}
            />
          ),
        })),
      ),
    )
  : null

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { name: 'theme-color', content: '#f5f5f5' },
      { title: 'Tempo TIPs' },
    ],
    links: [
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
      {
        rel: 'preload',
        href: '/fonts/pilat/Pilat-Book.woff2',
        as: 'font',
        type: 'font/woff2',
        crossOrigin: 'anonymous',
      },
      { rel: 'stylesheet', href: appCss },
    ],
  }),
  component: RootComponent,
  shellComponent: RootDocument,
})

function RootComponent() {
  return (
    <NuqsAdapter>
      <a className="skip-link" href="#content">
        Skip to content
      </a>
      <SiteHeader />
      <Outlet />
    </NuqsAdapter>
  )
}

function SiteHeader() {
  return (
    <header className="page site-header">
      <Link to="/" className="site-brand" aria-label="Tempo TIPs">
        <Wordmark className="site-wordmark" />
        <span className="site-brand-rule" aria-hidden="true" />
        <span aria-hidden="true">TIPs</span>
      </Link>
      <nav className="site-nav" aria-label="Site">
        <a
          className="site-nav-link"
          href="https://github.com/tempoxyz/tempo/tree/main/tips"
          target="_blank"
          rel="noopener noreferrer"
        >
          GitHub
          <ArrowUpRight />
        </a>
      </nav>
    </header>
  )
}

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        {DevTools && (
          <Suspense>
            <DevTools />
          </Suspense>
        )}
        <Scripts />
      </body>
    </html>
  )
}
