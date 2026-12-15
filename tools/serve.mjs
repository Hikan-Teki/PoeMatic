import './build.mjs'
import http from 'node:http'
import { readFile } from 'node:fs/promises'
const types = {
  html: 'text/html',
  js: 'text/javascript',
  css: 'text/css',
  svg: 'image/svg+xml',
  webp: 'image/webp',
  woff2: 'font/woff2',
  png: 'image/png',
  webmanifest: 'application/manifest+json',
}
export function server(port = 4173) {
  return http
    .createServer(async (req, res) => {
      try {
        const file = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html'
        if (!/^[a-z0-9-]+\.[a-z0-9]+$/.test(file)) throw Error()
        const data = await readFile('dist/' + file)
        res.writeHead(200, {
          'Content-Type': types[file.split('.').pop()] || 'text/plain',
          'Cache-Control': 'no-cache',
        })
        res.end(data)
      } catch {
        res.writeHead(404).end()
      }
    })
    .listen(port, '127.0.0.1')
}
if (import.meta.main || process.argv[1]?.replaceAll('\\', '/').endsWith('/tools/serve.mjs')) {
  server()
  console.log('http://127.0.0.1:4173')
}
