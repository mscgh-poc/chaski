import assert from 'node:assert/strict';
import { withLocalIdentity } from './local-identity.mjs';

await withLocalIdentity('developer', async (_token, { page }) => {
  await page.goto(
    `http://localhost:${process.env.CHASKI_FRONTEND_PORT}/create/templates/default/chaski-microservice`,
  );
  await page.getByLabel('Nombre', { exact: false }).fill('chaski-ui-smoke');
  await page
    .getByLabel('Descripción', { exact: false })
    .fill('Servicio creado desde formulario real');
  const owner = page.getByLabel(/Grupo propietario/);
  await owner.fill('Desarrollo');
  await page.getByRole('option').first().click();
  await page.getByRole('button', { name: 'Review', exact: true }).click();
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await page
    .getByText('Generado localmente; publicación pendiente H04', {
      exact: true,
    })
    .waitFor({ timeout: 30000 });
  assert(page.url().includes('/create/tasks/'));
  console.log(
    '[OK] Formulario → Review → Create → tarea completada con resultado local',
  );
});

await withLocalIdentity('viewer', async (_token, { page }) => {
  await page.goto(
    `http://localhost:${process.env.CHASKI_FRONTEND_PORT}/create`,
  );
  await page.getByText('Microservicio local Chaski', { exact: true }).waitFor();
  const createLinks = await page
    .locator('a[href*="/create/templates/default/chaski-microservice"]')
    .count();
  assert.equal(
    createLinks,
    0,
    'Viewer must not see the template creation link',
  );
  console.log('[OK] Viewer ve el catálogo de templates sin enlace de creación');
});
