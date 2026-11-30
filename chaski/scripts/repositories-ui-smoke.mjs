import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { demoTarget } from './common.mjs';
import { withLocalIdentity } from './local-identity.mjs';

// H04.3: protection query per operation from the real portal (OIDC + GitHub GET).
// Usage: --name=chaski-demo-x --evidence=Carpeta --expect=PENDING|VERIFIED
const target = demoTarget();
const expect =
  process.argv.find(a => a.startsWith('--expect='))?.slice(9) ?? 'VERIFIED';
assert(['PENDING', 'VERIFIED'].includes(expect), '--expect inválido');
const operation = JSON.parse(
  await fs.readFile(path.join(target.evidenceDir, 'publication.json'), 'utf8'),
);
assert.equal(operation.name, target.name);
const backend = `http://localhost:${process.env.CHASKI_BACKEND_PORT ?? 7008}`;
const result = { checkedAt: new Date().toISOString(), repository: operation.remoteUrl };

await withLocalIdentity('developer', async (token, { page }) => {
  const button = page.getByRole('button', {
    name: `Consultar protección de ${target.name}`,
  });
  await button.waitFor({ timeout: 30000 });
  await button.click();
  const card = page.locator('article', { has: button });
  await card
    .locator('[aria-live="polite"] strong')
    .filter({ hasNotText: 'CONSULTANDO' })
    .waitFor({ timeout: 30000 });
  const status = await card.locator('[aria-live="polite"] strong').innerText();
  const reason = await card.locator('[aria-live="polite"] p').innerText();
  await page.screenshot({
    path: path.join(target.evidenceDir, `portal-protection-${expect}.png`),
    fullPage: true,
  });
  assert.equal(status, expect, `Portal mostró ${status}: ${reason}`);
  const api = await fetch(
    `${backend}/api/chaski/repositories/${operation.id}/protection`,
    { headers: { authorization: `Bearer ${token}` } },
  );
  assert.equal(api.status, 200);
  const body = await api.json();
  assert.equal(body.status, expect);
  assert.equal(body.qualityGate, 'PENDING_H06');
  Object.assign(result, { developer: { status, reason, api: body } });
});

await withLocalIdentity('viewer', async (token, { page }) => {
  await page
    .getByRole('heading', { name: 'Repositorios publicados' })
    .waitFor({ timeout: 30000 });
  await page.waitForLoadState('networkidle');
  const visible = await page
    .getByRole('button', { name: `Consultar protección de ${target.name}` })
    .count();
  assert.equal(visible, 0, 'Viewer no debe ver repositorios ajenos');
  const api = await fetch(
    `${backend}/api/chaski/repositories/${operation.id}/protection`,
    { headers: { authorization: `Bearer ${token}` } },
  );
  assert.equal(api.status, 404, 'Viewer no debe consultar la operación');
  result.viewer = { cardVisible: false, apiStatus: api.status };
});

await fs.writeFile(
  path.join(target.evidenceDir, `portal-protection-${expect}.json`),
  JSON.stringify(result, null, 2),
);
console.log(JSON.stringify(result, null, 2));
