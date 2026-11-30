import { HeadContent, Outlet, Scripts, createRootRoute } from '@tanstack/react-router'
import { Footer, Nav } from '@tempoxyz/ds/marketing'
import { NuqsAdapter } from 'nuqs/adapters/tanstack-router'
import { lazy, Suspense } from 'react'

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
      <Nav
        action={{ href: tipsRepo, label: 'Propose a TIP' }}
        fixed
        home="Tempo TIPs home"
        links={[
          { href: '/', label: 'Proposals' },
          { href: 'https://tempo.xyz/developers', label: 'Developers' },
          { href: 'https://github.com/tempoxyz/tempo', label: 'GitHub' },
        ]}
        render={<RouterLink />}
        skipTo="#content"
      />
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
