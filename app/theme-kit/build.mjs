// Turns a theme's source folder into a .zip Sonora can install:
//
//   node theme-kit/build.mjs path/to/mytheme [mytheme.zip]
//
// The folder holds theme.json (id, name, version, description, and the look
// each variant has), index.jsx (whose default export carries Shell, tokens,
// strings, and variants, as a built-in theme's does), and thumbnail.webp. React
// and Sonora's own modules are left out and taken from the page it runs in.
//
// Only what the theme engine offers can be used (backend/theme_engine.json):
// that is what stays from one Sonora to the next. theme.json says which engine.
import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync, readdirSync, existsSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { deflateRawSync, crc32 } from 'node:zlib'

const [source, target] = process.argv.slice(2)
if (!source) { console.error('usage: node theme-kit/build.mjs <theme folder> [out.zip]'); process.exit(2) }
const folder = resolve(source)
const frontend = resolve(import.meta.dirname, '../frontend')
const need = createRequire(join(frontend, 'package.json'))
const load = (name) => import(pathToFileURL(need.resolve(name)).href)
const { build } = await load('vite')
const react = (await load('@vitejs/plugin-react')).default

const manifest = JSON.parse(readFileSync(join(folder, 'theme.json'), 'utf8'))
const engine = JSON.parse(readFileSync(resolve(import.meta.dirname, '../backend/theme_engine.json'), 'utf8'))
if (manifest.themeEngine !== engine.engine) {
  console.error(`theme.json says themeEngine ${manifest.themeEngine}; this kit builds for ${engine.engine}`)
  process.exit(1)
}
const SHARED = new Set(['react', 'react-dom', 'react/jsx-runtime'])
const PREFIX = 'sonora:'
const used = new Set()
const wrong = new Set()
const stills = /[\\/]thumbnail(-light|-dark)?\.(webp|png|jpe?g)$/

const share = {
  name: 'sonora-shared', enforce: 'pre',
  resolveId(id, from) {
    if (SHARED.has(id)) { used.add(id); return { id: PREFIX + id, external: true } }
    const at = id.replaceAll('\\', '/').lastIndexOf('frontend/src/')
    if (from && at >= 0 && /\.jsx?$/.test(id)) {
      const name = id.slice(at + 'frontend/src/'.length)
      used.add(name)
      return { id: PREFIX + name, external: true }
    }
    // The chooser's pictures travel beside the code, not in it.
    if (from && stills.test(id)) return '\0still'
    return null
  },
  load: (id) => (id === '\0still' ? 'export default ""' : null),
  transform(code, id) {
    if (!/\.jsx?$/.test(id)) return null
    for (const [, clause, module] of code.matchAll(/^\s*(?:import|export)\s+([^'";]*?)\s+from\s+['"][^'"]*?frontend\/src\/([\w./-]+\.jsx?)['"]/gm)) {
      const offered = engine.modules[module]
      if (!offered) { wrong.add(module); continue }
      const names = (clause.match(/\{([^}]*)\}/)?.[1] || '').split(',').map((part) => part.trim().split(/\s+as\s+/)[0]).filter(Boolean)
      if (/^\w/.test(clause)) names.push('default')
      for (const name of names) if (!offered.includes(name)) wrong.add(`${name} from ${module}`)
    }
    return null
  },
  buildEnd() {
    if (wrong.size) this.error(`theme engine ${engine.engine} does not offer: ${[...wrong].join(', ')}`)
  },
}

const out = mkdtempSync(join(tmpdir(), 'sonora-theme-'))
try {
  await build({
    configFile: false, root: folder, logLevel: 'warn', plugins: [share, react()],
    define: { 'process.env.NODE_ENV': '"production"' },
    resolve: { alias: { '@material/material-color-utilities': need.resolve('@material/material-color-utilities') } },
    build: {
      outDir: out, emptyOutDir: true, assetsInlineLimit: Infinity, cssCodeSplit: false, minify: true,
      lib: { entry: join(folder, 'index.jsx'), formats: ['iife'], name: 'SonoraTheme', fileName: () => 'theme.js', cssFileName: 'theme' },
      rollupOptions: { output: { globals: (id) => `sonoraShared[${JSON.stringify(id.replace(PREFIX, ''))}]` } },
    },
  })
  const files = { 'theme.json': readFileSync(join(folder, 'theme.json')), 
    'theme.js': Buffer.concat([readFileSync(join(out, 'theme.js')), Buffer.from('\nexport default SonoraTheme;\n')]) }
  if (existsSync(join(out, 'theme.css'))) files['theme.css'] = readFileSync(join(out, 'theme.css'))
  for (const name of readdirSync(folder)) if (stills.test('/' + name)) files[name] = readFileSync(join(folder, name))
  const zip = resolve(target || `${manifest.id || basename(folder)}.zip`)
  writeFileSync(zip, pack(files))
  for (const [name, body] of Object.entries(files)) console.log(`${name.padEnd(24)} ${body.length}`)
  console.log(`${zip}: ${readFileSync(zip).length} bytes, using ${used.size} shared modules`)
} finally { rmSync(out, { recursive: true, force: true }) }

// A plain zip: each file deflated, then the directory of them.
function pack(files) {
  const parts = [], list = []
  let at = 0
  for (const [name, body] of Object.entries(files)) {
    const label = Buffer.from(name), data = deflateRawSync(body, { level: 9 })
    const head = Buffer.alloc(26)
    head.writeUInt16LE(20, 0); head.writeUInt16LE(8, 4); head.writeUInt16LE(33, 8)
    head.writeUInt32LE(crc32(body), 10); head.writeUInt32LE(data.length, 14); head.writeUInt32LE(body.length, 18); head.writeUInt16LE(label.length, 22)
    parts.push(Buffer.from('PK\x03\x04', 'latin1'), head, label, data)
    const tail = Buffer.alloc(16); tail.writeUInt32LE(at, 12)
    list.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), head.subarray(0, 26), tail.subarray(2), label)
    at += 30 + label.length + data.length
  }
  const directory = Buffer.concat(list), end = Buffer.alloc(18), n = Object.keys(files).length
  end.writeUInt16LE(n, 4); end.writeUInt16LE(n, 6); end.writeUInt32LE(directory.length, 8); end.writeUInt32LE(at, 12)
  return Buffer.concat([...parts, directory, Buffer.from('PK\x05\x06', 'latin1'), end])
}
