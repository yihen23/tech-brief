// Shows the website on this computer: npm start, then open the address it prints.
import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../site', import.meta.url))
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' }

export const serve = (port = 0) => new Promise(ready => {
  const server = http.createServer(async (request, response) => {
    const path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '')
    try {
      const file = await readFile(join(ROOT, path.endsWith('/') ? path + 'index.html' : path))
      response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? (path.endsWith('/') ? TYPES['.html'] : 'application/octet-stream'), 'cache-control': 'no-cache' }).end(file)
    } catch { response.writeHead(404).end('Not found') }
  }).listen(port, '127.0.0.1', () => ready(server))
})

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = await serve(Number(process.env.PORT ?? 8080))
  console.log(`Tech Brief is running at http://localhost:${server.address().port}`)
}
