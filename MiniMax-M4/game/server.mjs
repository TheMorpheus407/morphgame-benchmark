// NAHT — local static file server. Node built-ins only; no install step is needed to play.
//   node server.mjs            -> http://localhost:5173/
//   PORT=8080 node server.mjs  -> other port
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const HOST = process.env.HOST || '127.0.0.1';
const FIRST_PORT = Number(process.env.PORT) || 5173;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.ogg': 'audio/ogg',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.ico': 'image/x-icon'
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, Object.assign({ 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache' }, headers));
  res.end(body);
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') { send(res, 405, 'Methode nicht erlaubt'); return; }
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
  catch { send(res, 400, 'Ungültige Anfrage'); return; }
  if (pathname.endsWith('/')) pathname += 'index.html';
  const file = path.normalize(path.join(ROOT, pathname));
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) { send(res, 403, 'Zugriff verweigert'); return; }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { send(res, 404, 'Nicht gefunden: ' + pathname); return; }
    const headers = {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Content-Length': st.size,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff'
    };
    res.writeHead(200, headers);
    if (req.method === 'HEAD') { res.end(); return; }
    const stream = fs.createReadStream(file);
    stream.on('error', () => { res.destroy(); });
    stream.pipe(res);
  });
});

let port = FIRST_PORT;
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE' && port < FIRST_PORT + 20) {
    port += 1;
    server.listen(port, HOST);
    return;
  }
  console.error('Server konnte nicht starten:', err.message);
  process.exit(1);
});
server.on('listening', () => {
  console.log('NAHT läuft auf http://localhost:' + port + '/  (Strg+C beendet den Server)');
});
server.listen(port, HOST);
