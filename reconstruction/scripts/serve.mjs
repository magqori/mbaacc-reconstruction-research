import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const cliArgs = process.argv.slice(2);
let releaseRoot = null;
for (let index = 0; index < cliArgs.length; index += 1) {
  if (cliArgs[index] === '--root' && cliArgs[index + 1]) {
    releaseRoot = path.resolve(scriptDir, '..', cliArgs[index + 1]);
    index += 1;
  }
}
const projectRoot = releaseRoot ?? path.resolve(scriptDir, '..', '..');
const port = Number(process.env.PORT ?? 8000);
const host = process.env.HOST ?? '127.0.0.1';

const MIME_TYPES = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.webmanifest', 'application/manifest+json; charset=utf-8'],
  ['.bin', 'application/octet-stream'],
  ['.txt', 'text/plain; charset=utf-8'],
  ['.ini', 'text/plain; charset=utf-8'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.ogg', 'audio/ogg'],
  ['.wav', 'audio/wav'],
]);

function contentType(filePath) {
  return MIME_TYPES.get(path.extname(filePath).toLowerCase()) ?? 'application/octet-stream';
}

function parseRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match) {
    return null;
  }
  let start;
  let end;
  if (match[1] === '' && match[2] !== '') {
    const suffix = Number(match[2]);
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === '' ? size - 1 : Number(match[2]);
  }
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start > end || start >= size) {
    return null;
  }
  return { start, end: Math.min(end, size - 1) };
}

const server = http.createServer((request, response) => {
  try {
    const method = request.method ?? 'GET';
    if (method !== 'GET' && method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD' });
      response.end();
      return;
    }
    const requestUrl = new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`);
    if (!releaseRoot && requestUrl.pathname === '/') {
      response.writeHead(302, { Location: '/reconstruction/game/' });
      response.end();
      return;
    }
    if (!releaseRoot && (requestUrl.pathname === '/demo' || requestUrl.pathname === '/demo/')) {
      response.writeHead(302, { Location: '/reconstruction/demo/' });
      response.end();
      return;
    }
    let relativePath;
    try {
      relativePath = decodeURIComponent(requestUrl.pathname);
    } catch {
      response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Bad request path');
      return;
    }
    let filePath = path.resolve(projectRoot, `.${relativePath}`);
    if (filePath !== projectRoot && !filePath.startsWith(`${projectRoot}${path.sep}`)) {
      response.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Forbidden');
      return;
    }
    let stat;
    try {
      stat = fs.statSync(filePath);
      if (stat.isDirectory()) {
        filePath = path.join(filePath, 'index.html');
        stat = fs.statSync(filePath);
      }
    } catch {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Not found');
      return;
    }
    if (!stat.isFile()) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Not found');
      return;
    }
    const headers = {
      'Content-Type': contentType(filePath),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-cache',
    };
    const rangeHeader = request.headers.range;
    if (rangeHeader) {
      const range = parseRange(rangeHeader, stat.size);
      if (!range) {
        response.writeHead(416, { ...headers, 'Content-Range': `bytes */${stat.size}` });
        response.end();
        return;
      }
      response.writeHead(206, {
        ...headers,
        'Content-Length': String(range.end - range.start + 1),
        'Content-Range': `bytes ${range.start}-${range.end}/${stat.size}`,
      });
      if (method === 'HEAD') {
        response.end();
        return;
      }
      fs.createReadStream(filePath, { start: range.start, end: range.end }).pipe(response);
      return;
    }
    response.writeHead(200, { ...headers, 'Content-Length': String(stat.size) });
    if (method === 'HEAD') {
      response.end();
      return;
    }
    fs.createReadStream(filePath).pipe(response);
  } catch (error) {
    response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end(error instanceof Error ? error.message : String(error));
  }
});

server.listen(port, host, () => {
  console.log(`Serving ${projectRoot}`);
  if (releaseRoot) {
    console.log(`Open http://${host}:${port}/ (production installer; game at /game/)`);
  } else {
    console.log(`Open http://${host}:${port}/reconstruction/game/ (viewer: /reconstruction/demo/)`);
  }
  console.log('HTTP Range requests are enabled for .p archive loading.');
});
