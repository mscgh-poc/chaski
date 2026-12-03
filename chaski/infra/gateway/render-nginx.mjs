/**
 * H12.3: Controlled Nginx gateway config generator.
 * Never converts arbitrary OpenAPI fields into Nginx directives/paths:
 * only accepts a closed allowlist of versioned prefixes (/vN/) and host:port upstreams.
 */
export function renderGatewayConfig(routes) {
  if (!Array.isArray(routes) || routes.length === 0 || routes.length > 5) {
    throw new Error('Se requieren entre 1 y 5 rutas versionadas.');
  }
  const seen = new Set();
  const blocks = [];
  for (const route of routes) {
    if (!/^\/v[1-9]\d*\/$/.test(route?.prefix ?? '')) {
      throw new Error(`Prefijo no permitido: ${route?.prefix}`);
    }
    if (!/^[a-z0-9][a-z0-9.-]{1,62}:\d{2,5}$/.test(route?.upstream ?? '')) {
      throw new Error(`Upstream no permitido: ${route?.upstream}`);
    }
    if (seen.has(route.prefix)) {
      throw new Error(`Prefijo duplicado: ${route.prefix}`);
    }
    seen.add(route.prefix);
    blocks.push(
      [
        `  location ${route.prefix} {`,
        `    proxy_pass http://${route.upstream};`,
        '    proxy_set_header Host $host;',
        '    proxy_set_header X-Forwarded-For $remote_addr;',
        '  }',
      ].join('\n'),
    );
  }
  return [
    'events {}',
    'http {',
    '  server {',
    '    listen 8088;',
    '    location = /gateway/health {',
    '      return 200 \'{"status":"ok","gateway":"nginx-local"}\';',
    '      add_header Content-Type application/json;',
    '    }',
    ...blocks,
    '  }',
    '}',
    '',
  ].join('\n');
}
