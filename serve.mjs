import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/styles.css', ['styles.css', 'text/css']],
  ['/app.mjs', ['app.mjs', 'text/javascript']],
  ['/fixture.mjs', ['fixture.mjs', 'text/javascript']],
  ['/series-plan.mjs', ['series-plan.mjs', 'text/javascript']],
  ['/series-ui.mjs', ['series-ui.mjs', 'text/javascript']],
  ['/engine.mjs', ['engine.mjs', 'text/javascript']],
  ['/practice-budget.mjs', ['practice-budget.mjs', 'text/javascript']],
  ['/drill-file.mjs', ['drill-file.mjs', 'text/javascript']],
]);
const port = Number(process.env.PORT || 8193);
const server = createServer(async (req, res) => {
  const asset = assets.get(req.url?.split('?')[0]);
  if (!asset || !['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(404).end('Not found');
    return;
  }
  try {
    const data = await readFile(new URL('./public/' + asset[0], import.meta.url));
    res.writeHead(200, {
      'Content-Type': asset[1] + '; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      'Cache-Control': 'no-store',
    }).end(req.method === 'HEAD' ? undefined : data);
  } catch {
    res.writeHead(500).end('Local file unavailable');
  }
}).listen(port, '127.0.0.1', () => console.log('Draft Fire Drill: http://127.0.0.1:' + server.address().port));
