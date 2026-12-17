import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.NACHTLEITUNG_PORT || 4173);
const extensions = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};
const prefixes = ['/src/', '/assets/', '/node_modules/'];

createServer(async (request, response) => {
  try {
    const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const supported = request.method === 'GET' || request.method === 'HEAD';
    if (!supported || (path !== '/' && !prefixes.some(prefix => path.startsWith(prefix)))) {
      response.writeHead(404).end();
      return;
    }
    const file = resolve(root, path === '/' ? './index.html' : '.' + path);
    const contentType = extensions[extname(file)];
    if (!file.startsWith(root + sep) || !contentType) {
      response.writeHead(404).end();
      return;
    }
    const { size } = await stat(file);
    response.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': size,
      'X-Content-Type-Options': 'nosniff',
    });
    if (request.method === 'HEAD') response.end();
    else createReadStream(file).on('error', () => response.destroy()).pipe(response);
  } catch {
    response.writeHead(404).end();
  }
}).listen(port, '127.0.0.1', () => {
  console.log('NACHTLEITUNG läuft auf http://localhost:' + port);
});
