import { HeadContent, Outlet, Scripts, createRootRoute } from '@tanstack/react-router'
import { Link } from '@tanstack/react-router'
import { Footer } from '@tempoxyz/ds/marketing'
import { NuqsAdapter } from 'nuqs/adapters/tanstack-router'
import { lazy, Suspense } from 'react'

import { ArrowUpRight, Wordmark } from '#/lib/Brand'
import { RouterLink } from '#/lib/RouterLink'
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

/** Where TIPs are written and proposed. */
export const tipsRepo = 'https://github.com/tempoxyz/tempo/tree/main/tips'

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
      <Footer
        groups={[
          {
            title: 'Proposals',
            links: [
              { href: '/', label: 'All TIPs' },
              { href: tipsRepo, label: 'Propose a TIP' },
            ],
          },
          {
            title: 'Tempo',
            links: [
              { href: 'https://tempo.xyz', label: 'Tempo' },
              { href: 'https://tempo.xyz/developers', label: 'Developers' },
              { href: 'https://tempo.xyz/blog', label: 'Blog' },
            ],
          },
          {
            title: 'Source',
            links: [
              { href: 'https://github.com/tempoxyz/tempo', label: 'Tempo on GitHub' },
              { href: 'https://github.com/wevm/tips.sh', label: 'This site on GitHub' },
            ],
          },
        ]}
        homeLabel="Tempo TIPs home"
        legal={[{ href: 'https://tempo.xyz/privacy-policy', label: 'Privacy policy' }]}
        linkRender={<RouterLink />}
        socials={[
          { href: 'https://x.com/tempo', label: 'X' },
          { href: 'https://github.com/tempoxyz', label: 'GitHub' },
        ]}
      />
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
        <a className="site-nav-link" href={tipsRepo} target="_blank" rel="noopener noreferrer">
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
