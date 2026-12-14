import { createServer } from 'node:http';
import { handle } from './app.mjs';

// Binds to loopback by default. The container image sets HOST=0.0.0.0 *inside* the container,
// and compose publishes the port on the host's 127.0.0.1 only: the edge proxy is the way in.
const HOST = process.env.HOST ?? '127.0.0.1';
const PORT = Number(process.env.PORT ?? {{port}});

const server = createServer(async (req, res) => {
  const { status, body } = await handle(req.method, new URL(req.url, 'http://local').pathname);
  res.writeHead(status, { 'content-type': 'application/json', 'x-content-type-options': 'nosniff' });
  res.end(JSON.stringify(body));
});

// Timeouts shorter than every caller's, so the caller never waits on a request nobody serves.
server.requestTimeout = 15_000;
server.headersTimeout = 10_000;

server.listen(PORT, HOST, () => console.log(`{{name}} listening on ${HOST}:${PORT}`));

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
