import http from 'node:http'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

const types = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.css':'text/css', '.json':'application/json', '.webp':'image/webp',
  '.png':'image/png', '.jpg':'image/jpeg', '.svg':'image/svg+xml', '.woff2':'font/woff2',
  '.ogg':'audio/ogg', '.wav':'audio/wav', '.mp3':'audio/mpeg', '.flac':'audio/flac'
}
const port = Number(process.env.PORT || 4173)
http.createServer(async(req,res)=>{
  try {
    let file = decodeURIComponent(new URL(req.url,'http://localhost').pathname)
    if (file === '/') file = '/index.html'
    const root = import.meta.dirname
    const absolute = path.resolve(root,'.'+file)
    const type = types[path.extname(absolute)]
    if (!absolute.startsWith(root+path.sep) || !type) throw Error()
    const bytes = await readFile(absolute)
    res.writeHead(200,{'Content-Type':type, 'Content-Length':bytes.length, 'Cache-Control':'no-cache'})
    res.end(bytes)
  } catch {
    res.writeHead(404).end()
  }
}).listen(port,'127.0.0.1',()=>console.log('NACHTSTROM  http://localhost:'+port))
