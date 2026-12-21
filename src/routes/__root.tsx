import { HeadContent, Outlet, Scripts, createRootRoute } from '@tanstack/react-router'
import { Link } from '@tanstack/react-router'
import { NuqsAdapter } from 'nuqs/adapters/tanstack-router'
import { lazy, Suspense } from 'react'

import { Wordmark } from '#/lib/Brand'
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
      <SiteFooter />
    </NuqsAdapter>
  )
}

/** The wordmark and TIPs, centred, linking home. The page needs no other navigation. */
function SiteHeader() {
  return (
    <header className="site-header">
      <Link to="/" className="site-brand" aria-label="Tempo TIPs, all proposals">
        <Wordmark className="site-wordmark" />
        <span className="site-brand-rule" aria-hidden="true" />
        <span aria-hidden="true">TIPs</span>
      </Link>
    </header>
  )
}

const footerLinks = [
  { href: tipsRepo, label: 'Propose a TIP' },
  { href: 'https://github.com/tempoxyz/tempo', label: 'Tempo on GitHub' },
  { href: 'https://tempo.xyz', label: 'tempo.xyz' },
  { href: 'https://tempo.xyz/privacy-policy', label: 'Privacy' },
]

/** One centred line of plain links on the page's own ground. */
function SiteFooter() {
  return (
    <footer className="site-footer">
      <nav aria-label="Footer">
        <ul className="site-footer-links">
          {footerLinks.map((link) => (
            <li key={link.href}>
              <a href={link.href} target="_blank" rel="noopener noreferrer">
                {link.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </footer>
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
