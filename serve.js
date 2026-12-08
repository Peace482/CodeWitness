// Tiny static server so the page runs on http://localhost (camera and screen
// capture only work on localhost or https).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

const root = resolve(process.cwd());
const port = Number(process.env.PORT) || 8080;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

/**
 * Maps a URL path to a file inside the project folder, or null if it points outside.
 * Works the same on Windows, Mac and Linux.
 * @param {string} urlPath
 */
export function fileFor(urlPath) {
  const pathname = decodeURIComponent(urlPath.split('?')[0]);
  const relative = pathname === '/' || pathname === '' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = resolve(root, relative);
  return file === root || file.startsWith(root + sep) ? file : null;
}

createServer(async (req, res) => {
  const file = fileFor(new URL(req.url ?? '/', 'http://localhost').pathname);
  if (!file) return res.writeHead(403).end('Forbidden');
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(port, () => console.log(`Proctor prototype on http://localhost:${port}`));
