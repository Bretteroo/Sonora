import * as React from 'react'
import * as ReactDOM from 'react-dom'
import * as jsxRuntime from 'react/jsx-runtime'

// What Sonora shares with a theme that brings code: React, and the modules its
// own themes are written against, under the paths they have in the source. The
// theme's build (theme-kit/build.mjs) leaves these out and names them here, so
// an installed theme uses the page's own store and its own copy of React.
const OWN = import.meta.glob(['./lib/*.js', './lib/*.jsx', './components/**/*.jsx', './i18n/index.jsx',
                              '!./lib/theme*.js', '!./lib/themeCode.js'], { eager: true })

// The theme's build reads `default` and the names off one object; __esModule
// says which is which. Getters, so a value a module reassigns stays current.
function shared(module) {
  const out = { __esModule: true }
  for (const name of Object.keys(module)) Object.defineProperty(out, name, { enumerable: true, get: () => module[name] })
  return out
}

export function shareModules() {
  if (globalThis.sonoraShared) return
  const table = { react: shared(React), 'react-dom': shared(ReactDOM), 'react/jsx-runtime': shared(jsxRuntime) }
  for (const [path, module] of Object.entries(OWN)) table[path.slice(2)] = shared(module)
  globalThis.sonoraShared = Object.freeze(table)
}
