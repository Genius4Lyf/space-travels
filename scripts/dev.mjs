// Run the game and its API on this computer: DATABASE_URL=postgres://... npm run dev
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname, MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' }, port = Number(process.env.PORT || 3000);
export const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'), m = u.pathname.match(/^\/api\/([a-z]+)$/); res.status = c => { res.statusCode = c; return res; }; res.json = o => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
  if (u.pathname.startsWith('/api/')) {
    let h; try { h = m && (await import(`../api/${m[1]}.js`)).default; } catch {} if (!h) return res.status(404).json({ error: 'Not found.' });
    const b = []; for await (const c of req) b.push(c); req.body = Buffer.concat(b); req.query = Object.fromEntries(u.searchParams); return h(req, res);
  }
  try { const p = normalize(decodeURIComponent(u.pathname)); if (p.startsWith('/api') || p.includes('..')) throw 0; const f = join(ROOT, p.endsWith('/') ? p + 'index.html' : p), d = await readFile(f); res.setHeader('Content-Type', MIME[extname(f)] || 'application/octet-stream'); res.end(d); } catch { res.status(404).end('Not found'); }
}).listen(port, () => console.log(`Downrange is at http://localhost:${port}`));
