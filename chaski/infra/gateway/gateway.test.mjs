import test from 'node:test';
import assert from 'node:assert/strict';
import { renderGatewayConfig } from './render-nginx.mjs';

test('renderGatewayConfig renders parallel versioned routes safely', () => {
  const conf = renderGatewayConfig([
    { prefix: '/v1/', upstream: 'api-v1:4010' },
    { prefix: '/v2/', upstream: 'api-v2:4011' },
  ]);
  assert.match(conf, /location \/v1\/ \{/);
  assert.match(conf, /location \/v2\/ \{/);
  assert.match(conf, /proxy_pass http:\/\/api-v1:4010;/);
  assert.match(conf, /proxy_pass http:\/\/api-v2:4011;/);
});

test('renderGatewayConfig rejects directive injection and non-versioned paths', () => {
  assert.throws(() => renderGatewayConfig([{ prefix: '/v1/; return 200;', upstream: 'api:4010' }]));
  assert.throws(() => renderGatewayConfig([{ prefix: '/admin/', upstream: 'api:4010' }]));
  assert.throws(() => renderGatewayConfig([{ prefix: '/v1/', upstream: 'http://evil; exec' }]));
  assert.throws(() =>
    renderGatewayConfig([
      { prefix: '/v1/', upstream: 'api:4010' },
      { prefix: '/v1/', upstream: 'api:4011' },
    ]),
  );
});
