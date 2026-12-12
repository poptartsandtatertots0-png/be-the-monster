// BE THE MONSTER — HTTP + WebSocket сервер (Node.js + ws). Вся игровая логика — в shared/game.js.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import { MAP_IDS, MODE_IDS, MAP_NAMES, MODE_NAMES } from './core.js';
import { rooms, openSocket, startLoop } from './game.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = __dirname;
const THREE_DIR = path.join(ROOT, 'node_modules', 'three');
export { T } from './game.js';

// ---------------- HTTP ----------------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.map': 'application/json',
};
function indexHtml() {
  let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const local = fs.existsSync(path.join(THREE_DIR, 'build', 'three.module.js'));
  const base = local ? '/vendor/three/' : 'https://cdn.jsdelivr.net/npm/three@0.170.0/';
  const map = { imports: { three: base + 'build/three.module.js', 'three/addons/': base + 'examples/jsm/' } };
  return html.replace('<!--IMPORTMAP-->', `<script type="importmap">${JSON.stringify(map)}</script>`);
}
function serveFile(res, file, cache) {
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Не найдено'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': cache });
    res.end(data);
  });
}
function under(base, rel) {
  const full = path.normalize(path.join(base, rel));
  return full.startsWith(base + path.sep) ? full : null;
}
function httpHandler(req, res) {
  const url = new URL(req.url, 'http://x');
  let p = decodeURIComponent(url.pathname);
  if (p === '/healthz') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ ok: true, rooms: rooms.size })); }
  if (p === '/' || p === '/index.html') {
    res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache' });
    return res.end(indexHtml());
  }
  let file = null, cache = 'no-cache';
  if (p.startsWith('/vendor/three/')) { file = under(THREE_DIR, p.slice(14)); cache = 'public, max-age=86400'; }
  else if (/^\/[A-Za-z0-9_-]+\.(js|css)$/.test(p) && p !== '/server.js') file = path.join(ROOT, p.slice(1));
  if (!file) { res.writeHead(403); return res.end(); }
  serveFile(res, file, cache);
}

export function startServer(port = Number(process.env.PORT) || 3000) {
  const server = http.createServer(httpHandler);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });
  wss.on('connection', (ws) => {
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    const h = openSocket(ws);
    ws.on('message', (data) => h.message(data.toString()));
    ws.on('close', () => h.close());
    ws.on('error', () => {});
  });
  const stopLoop = startLoop();
  const hb = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) { ws.terminate(); continue; }
      ws.isAlive = false;
      try { ws.ping(); } catch { /* ignore */ }
    }
  }, 15000);
  return new Promise((resolve) => {
    server.listen(port, () => {
      const addr = server.address();
      resolve({
        port: typeof addr === 'object' && addr ? addr.port : port,
        rooms,
        close: () => new Promise((r) => {
          stopLoop(); clearInterval(hb);
          for (const ws of wss.clients) ws.terminate();
          wss.close(); server.close(() => r());
        }),
      });
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startServer().then((s) => {
    console.log(`BE THE MONSTER запущен: http://localhost:${s.port}`);
    console.log(`Карты: ${MAP_IDS.map((i) => MAP_NAMES[i]).join(', ')}; режимы: ${MODE_IDS.map((i) => MODE_NAMES[i]).join(', ')}`);
  });
  process.on('uncaughtException', (e) => console.error('uncaught', e));
  process.on('unhandledRejection', (e) => console.error('unhandled', e));
}
