import { createServer } from 'node:http';
import { spawn } from 'node:child_process';

const host = '127.0.0.1';
const port = Number(process.env.PORT || 4175);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be a valid TCP port');

const server = createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/readyz') {
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ status: 'ok', host, port, runtime: 'node-internalbrowser-probe' }));
    return;
  }
  if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'", 'x-content-type-options': 'nosniff' });
    res.end('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Local runtime probe</title><style>body{font:17px system-ui;margin:2rem;max-width:40rem}code{overflow-wrap:anywhere}</style><h1>Internal browser probe loaded</h1><p>The Node loopback server responded while a-Shell opened this page.</p><p><a href="/readyz">Check readiness JSON</a></p><p>Record whether the a-Shell prompt returns while this page is visible. Swipe back to return to the terminal.</p></html>');
    return;
  }
  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
  res.end('Not found');
});

server.listen(port, host, () => {
  const url = `http://${host}:${port}`;
  console.log(`Probe listening at ${url}`);
  console.log(`Open ${url}/readyz only if the internal browser page does not load.`);
  const browser = spawn('internalbrowser', [url], { stdio: 'inherit' });
  browser.on('error', (error) => {
    console.error(`Could not launch internalbrowser (${error.code || 'error'}).`);
    server.close(() => { process.exitCode = 1; });
  });
  browser.on('close', (code) => {
    console.log(`internalbrowser command returned (${code ?? 'signal'}); probe server remains active.`);
    console.log('Swipe back to the terminal and press Ctrl+C to stop the probe server.');
  });
});

process.on('SIGINT', () => server.close(() => { process.exitCode = 130; }));
