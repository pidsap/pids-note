import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, posix } from 'node:path'
import { gzipSync } from 'node:zlib'
import { init, parse } from 'es-module-lexer'

const root = process.argv[2] ?? 'dist'
const html = readFileSync(join(root, 'index.html'), 'utf8')
const initial = new Set([...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.(?:js|css))"/g)].map(match => match[1]))
assert([...initial].some(file => file.endsWith('.js')), 'No JavaScript entry in built HTML')
assert([...initial].some(file => file.endsWith('.css')), 'No stylesheet in built HTML')
await init
let gzipBytes = 0
for (const file of initial) {
  const content = readFileSync(join(root, file))
  gzipBytes += gzipSync(content).length
  if (file.endsWith('.js')) {
    const [imports] = parse(content.toString())
    for (const { n: name, d: dynamic } of imports) {
      if (dynamic !== -1 || !name) continue
      const dependency = name.startsWith('/') ? name.slice(1) : posix.join(posix.dirname(file), name)
      initial.add(dependency)
    }
  }
}
const files = readdirSync(root, { recursive: true }).filter(file => statSync(join(root, file)).isFile())
const totalBytes = files.reduce((sum, file) => sum + statSync(join(root, file)).size, 0)
console.log(`Production assets: ${totalBytes} bytes; initial JS/CSS: ${gzipBytes} bytes gzip in ${initial.size} files`)
assert(totalBytes <= 4_100_000, 'Production assets exceed 4.1 MB')
assert(gzipBytes <= 110_000, 'Initial JS/CSS exceeds 110 kB gzip')
assert(initial.size <= 5, 'Initial JS/CSS exceeds 5 requests')
assert(![...initial].some(file => file.includes('heic-to')), 'HEIC decoder loaded on startup')
assert(!files.some(file => file.startsWith('demo/') || file.includes('/demoPages-')), 'Demo included in production')
