import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

// API real y deliberadamente mínima. No procesa rutas/órdenes desde OpenAPI.
export function createApi() {
  return createServer((req, res) => {
    res.setHeader('content-type', 'application/json');
    res.setHeader('x-content-type-options', 'nosniff');
    if (req.method === 'GET' && req.url === '/v1/items') {
      res.writeHead(200);
      res.end(JSON.stringify([{ id: 'item-1', name: 'Chaski' }]));
    } else {
      res.writeHead(404);
      res.end(JSON.stringify({ error: 'Not found' }));
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createApi().listen(8080, '0.0.0.0');
}
