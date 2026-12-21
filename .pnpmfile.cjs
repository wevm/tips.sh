// `ondine`, `zyzz` and its `unplugin` list `vite` as an optional peer, which stops pnpm from auto-installing `vite@7` for the other plugins.
// Zyzz's plugin calls Vite 8's `transformWithOxc`, so it takes Vite+'s core (the `vite` override) as its own dependency instead.
const dropVitePeer = new Set(['ondine', 'zyzz', 'unplugin'])

module.exports = {
  hooks: {
    readPackage(pkg) {
      if (dropVitePeer.has(pkg.name)) delete pkg.peerDependencies?.vite
      if (pkg.name === 'zyzz') {
        pkg.dependencies = { ...pkg.dependencies, vite: 'npm:@voidzero-dev/vite-plus-core@0.1.16' }
      }
      return pkg
    },
  },
}
