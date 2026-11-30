import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { loadEnvFile } from './common.mjs';
import fs from 'node:fs/promises';

loadEnvFile({ required: true });
const frontend = `http://localhost:${process.env.CHASKI_FRONTEND_PORT}`;
const backend = `http://localhost:${process.env.CHASKI_BACKEND_PORT}`;
const browser = await chromium.launch({ headless: true });
let developerTaskId;
try {
  for (const username of ['developer', 'operator', 'approver', 'viewer']) {
    const context = await browser.newContext();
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
      const headers = {
        'X-Requested-With': 'XMLHttpRequest',
        origin: frontend,
      };
      const refresh = await context.request.get(
        `${backend}/api/auth/oidc/refresh?env=development`,
        { headers },
      );
      assert.equal(refresh.status(), 200, `${username}: refresh`);
      const session = await refresh.json();
      const token = session.backstageIdentity.token;
      assert.equal(
        session.backstageIdentity.identity.userEntityRef,
        `user:default/${username}`,
      );
      const authorization = { authorization: `Bearer ${token}` };
      const catalog = await context.request.get(
        `${backend}/api/catalog/entities/by-name/component/default/chaski-portal`,
        { headers: authorization },
      );
      assert.equal(catalog.status(), 200);
      const entity = await catalog.json();
      for (const type of ['ownedBy', 'partOf', 'providesApi', 'dependsOn']) {
        assert(
          entity.relations.some(relation => relation.type === type),
          `Missing ${type}`,
        );
      }
      const names = [
        'chaski.service.create',
        'chaski.promotion.approve',
        'chaski.promotion.request',
      ];
      const permissions = await context.request.post(
        `${backend}/api/permission/authorize`,
        {
          headers: authorization,
          data: {
            items: names.map((name, i) => ({
              id: String(i),
              permission: {
                type: 'basic',
                name,
                attributes: { action: 'create' },
              },
            })),
          },
        },
      );
      assert.equal(permissions.status(), 200);
      const result = (await permissions.json()).items.map(item => item.result);
      assert.deepEqual(result, [
        ['developer', 'operator'].includes(username) ? 'ALLOW' : 'DENY',
        username === 'approver' ? 'ALLOW' : 'DENY',
        username === 'operator' ? 'ALLOW' : 'DENY',
      ]);
      // Direct HTTP mutation: no role may bypass the controlled creation path.
      const mutation = await context.request.post(
        `${backend}/api/catalog/locations`,
        {
          headers: authorization,
          data: {
            type: 'url',
            target: 'https://example.invalid/catalog-info.yaml',
          },
        },
      );
      assert.equal(mutation.status(), 403);
      if (process.argv.includes('--templates')) {
        if (developerTaskId && username !== 'developer') {
          const otherTask = await context.request.get(
            `${backend}/api/scaffolder/v2/tasks/${developerTaskId}`,
            { headers: authorization },
          );
          assert(
            [403, 404].includes(otherTask.status()),
            'Other users must not read task details',
          );
        }
        const input = {
          templateRef: 'template:default/chaski-microservice',
          values: {
            name: 'chaski-smoke-service',
            description: 'Smoke local',
            owner: 'group:default/chaski-development',
            system: 'system:default/chaski-demo',
            runtime: 'node24',
            visibility: 'private',
          },
        };
        const createTask = async values =>
          context.request.post(`${backend}/api/scaffolder/v2/tasks`, {
            headers: authorization,
            data: { ...input, values },
          });
        const completed = async id => {
          for (let i = 0; i < 60; i++) {
            const response = await context.request.get(
              `${backend}/api/scaffolder/v2/tasks/${id}`,
              { headers: authorization },
            );
            assert.equal(response.status(), 200, 'task ownership');
            const task = await response.json();
            if (['completed', 'failed', 'cancelled'].includes(task.status))
              return task;
            await new Promise(resolve => setTimeout(resolve, 500));
          }
          throw new Error('La generación no terminó en 30s');
        };
        if (['viewer', 'approver'].includes(username)) {
          assert.equal(
            (await createTask(input.values)).status(),
            403,
            'task creation must be denied',
          );
          console.log(`[OK] ${username}: POST Scaffolder 403`);
        } else {
          const owner =
            username === 'developer'
              ? 'group:default/chaski-development'
              : 'group:default/chaski-operations';
          const creation = await createTask({ ...input.values, owner });
          assert.equal(creation.status(), 201);
          const { id } = await creation.json();
          if (username === 'developer') developerTaskId = id;
          assert.equal((await completed(id)).status, 'completed', `task ${id}`);
          const directory = new URL(
            `../runtime/generated/${id}/`,
            import.meta.url,
          );
          const pkg = JSON.parse(
            await fs.readFile(new URL('package.json', directory), 'utf8'),
          );
          assert.equal(pkg.name, input.values.name);
          assert.equal(
            JSON.parse(
              await fs.readFile(
                new URL('catalog-info.yaml', directory),
                'utf8',
              ),
            ).spec.owner,
            owner,
          );
          if (username === 'developer') {
            const repeat = await createTask({ ...input.values, owner });
            const repeatedId = (await repeat.json()).id;
            assert.equal((await completed(repeatedId)).status, 'completed');
            for (const file of [
              'package.json',
              'yarn.lock',
              'src/app.ts',
              'catalog-info.yaml',
              'helm/templates/workload.yaml',
            ]) {
              const repeatedDirectory = new URL(
                `../runtime/generated/${repeatedId}/`,
                import.meta.url,
              );
              assert.equal(
                await fs.readFile(new URL(file, directory), 'utf8'),
                await fs.readFile(new URL(file, repeatedDirectory), 'utf8'),
                `Non-deterministic ${file}`,
              );
            }
          }
          const forbiddenOwner =
            username === 'developer'
              ? 'group:default/chaski-operations'
              : 'group:default/chaski-development';
          const invalid = await createTask({
            ...input.values,
            owner: forbiddenOwner,
          });
          assert.equal(invalid.status(), 201);
          assert.equal(
            (await completed((await invalid.json()).id)).status,
            'failed',
            'forged owner must fail',
          );
          console.log(
            `[OK] ${username}: generación real ${id}; ownership ajeno rechazado`,
          );
        }
      }
      const logout = await context.request.post(
        `${backend}/api/auth/oidc/logout?env=development`,
        { headers },
      );
      assert.equal(logout.status(), 200);
      const afterLogout = await context.request.get(
        `${backend}/api/auth/oidc/refresh?env=development`,
        { headers },
      );
      assert.equal(afterLogout.status(), 401);
      console.log(`[OK] ${username}: OIDC, catálogo, RBAC, POST 403 y logout`);
    } finally {
      await context.close();
    }
  }
  const guest = await fetch(`${backend}/api/auth/guest/refresh`);
  assert(!guest.ok, 'Guest must not issue credentials');
  const anonymous = await fetch(`${backend}/api/catalog/entities`);
  assert.equal(anonymous.status, 401);
  console.log('[OK] guest deshabilitado; API sin sesión devuelve 401');
} finally {
  await browser.close();
}
