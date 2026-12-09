const { createReadStream, statSync } = require('node:fs');
const { createServer } = require('node:http');
const { extname, resolve, sep } = require('node:path');
const root = resolve(__dirname, '../www');
const prefix = '/tictactoe-game/';
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.ttf': 'font/ttf', '.otf': 'font/otf',
};

function serve(request, response) {
  try {
    const url = new URL(request.url, 'http://localhost');
    let path = decodeURIComponent(url.pathname);
    if (path.startsWith(prefix)) path = path.slice(prefix.length);
    if (path.endsWith('/') || path === '') path += 'index.html';
    const file = resolve(root, path.replace(/^[/\\]+/, ''));
    if (!file.startsWith(root + sep) || !statSync(file).isFile()) throw new Error('Missing file');
    response.writeHead(200, {
      'Content-Type': mime[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    createReadStream(file).pipe(response);
  } catch {
    response.writeHead(404);
    response.end('File not found');
  }
}

if (require.main === module) {
  const port = Number(process.argv[2] ?? 8788);
  createServer(serve).listen(port, '127.0.0.1', () => {
    console.log(`http://127.0.0.1:${port}${prefix}menu.html`);
  });
}
module.exports = { serve };
