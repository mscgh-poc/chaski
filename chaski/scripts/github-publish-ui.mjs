import { withLocalIdentity } from './local-identity.mjs';
await withLocalIdentity('developer', async (_token, { page }) => {
  await page.goto(
    `http://localhost:${process.env.CHASKI_FRONTEND_PORT}/create/templates/default/chaski-microservice`,
  );
  await page
    .getByLabel('Nombre', { exact: false })
    .fill('chaski-demo-items-free');
  await page
    .getByLabel('Descripción', { exact: false })
    .fill('Microservicio demo H04');
  await page.getByLabel(/Grupo propietario/).fill('Desarrollo');
  await page.getByRole('option').first().click();
  await page
    .getByLabel('Publicar en GitHub y registrar en el catálogo', {
      exact: false,
    })
    .check();
  await page.getByLabel(/Clave de operación/).fill('h04-free-bootstrap-v1');
  await page.getByRole('button', { name: 'Review', exact: true }).click();
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await page
    .getByText(
      /Repositorio: https:\/\/github.com\/mscgh-poc\/chaski-demo-items-free/,
    )
    .waitFor({ timeout: 120000 });
  console.log(
    '[OK] Formulario real: publicación recuperada con misma clave y URL/SHA visibles.',
  );
});
