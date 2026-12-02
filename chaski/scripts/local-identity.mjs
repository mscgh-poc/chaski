import { chromium } from '@playwright/test';
import { loadEnvFile } from './common.mjs';

/** Real browser OIDC for local verification; never stores tokens. */
export async function withLocalIdentity(username, operation) {
  loadEnvFile({ required: process.env.CHASKI_CONTAINER !== '1' });
  const frontend = `http://localhost:${process.env.CHASKI_FRONTEND_PORT}`;
  const backend = `http://localhost:${process.env.CHASKI_BACKEND_PORT}`;
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const headers = { 'X-Requested-With': 'XMLHttpRequest', origin: frontend };
  try {
    const page = await context.newPage();
    await page.goto(frontend);
    const popupPromise = page.waitForEvent('popup');
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    const popup = await popupPromise;
    await popup.locator('#username').fill(username);
    await popup
      .locator('#password')
      .fill(process.env[`KEYCLOAK_${username.toUpperCase()}_PASSWORD`]);
    await popup.locator('#kc-login').click();
    await page
      .getByRole('heading', { name: 'Estado de la plataforma' })
      .waitFor({ timeout: 30000 });
    const refresh = await context.request.get(
      `${backend}/api/auth/oidc/refresh?env=development`,
      { headers },
    );
    if (refresh.status() !== 200)
      throw new Error('No se obtuvo sesión OIDC local.');
    const session = await refresh.json();
    return await operation(session.backstageIdentity.token, { page, context });
  } finally {
    await context.request
      .post(`${backend}/api/auth/oidc/logout?env=development`, { headers })
      .catch(() => {});
    await browser.close();
  }
}
