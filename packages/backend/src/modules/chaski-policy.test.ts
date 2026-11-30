import {
  AuthorizeResult,
  createPermission,
} from '@backstage/plugin-permission-common';
import type { PolicyQueryUser } from '@backstage/plugin-permission-node';
import { ChaskiPolicy } from './chaski-policy';
import {
  actionExecutePermission,
  taskReadPermission,
} from '@backstage/plugin-scaffolder-common/alpha';

const policy = new ChaskiPolicy();
const user = (groups: string[]) =>
  ({
    info: {
      userEntityRef: 'user:default/test',
      ownershipEntityRefs: groups.map(group => `group:default/chaski-${group}`),
    },
  } as PolicyQueryUser);
async function decision(name: string, groups: string[]) {
  return (
    await policy.handle(
      {
        permission: createPermission({ name, attributes: { action: 'read' } }),
      },
      user(groups),
    )
  ).result;
}

describe('Chaski RBAC', () => {
  it('limits Scaffolder to the validated generator and tasks to their creator', async () => {
    const action = await policy.handle(
      { permission: actionExecutePermission },
      user(['development']),
    );
    expect(action).toMatchObject({
      result: 'CONDITIONAL',
      conditions: {
        rule: 'HAS_ACTION_ID',
        params: { actionId: 'chaski:service:generate' },
      },
    });
    const task = await policy.handle(
      { permission: taskReadPermission },
      user(['viewers']),
    );
    expect(task).toMatchObject({
      result: 'CONDITIONAL',
      conditions: {
        rule: 'IS_TASK_OWNER',
        params: { createdBy: ['user:default/test'] },
      },
    });
    expect(
      (
        await policy.handle(
          { permission: actionExecutePermission },
          user(['viewers']),
        )
      ).result,
    ).toBe(AuthorizeResult.DENY);
  });
  it.each(['development', 'operations', 'approvers', 'viewers'])(
    'permits catalog reads for %s',
    async group => {
      expect(await decision('catalog.entity.read', [group])).toBe(
        AuthorizeResult.ALLOW,
      );
    },
  );
  it.each(['development', 'operations'])(
    'permits service creation for %s',
    async group => {
      expect(await decision('chaski.service.create', [group])).toBe(
        AuthorizeResult.ALLOW,
      );
    },
  );
  it.each(['viewers', 'approvers'])(
    'denies creation for %s even with forged read attributes',
    async group => {
      expect(await decision('chaski.service.create', [group])).toBe(
        AuthorizeResult.DENY,
      );
    },
  );
  it('restricts promotions and operations to their explicit roles', async () => {
    expect(await decision('chaski.promotion.approve', ['development'])).toBe(
      AuthorizeResult.DENY,
    );
    expect(await decision('chaski.promotion.approve', ['operations'])).toBe(
      AuthorizeResult.DENY,
    );
    expect(await decision('chaski.promotion.approve', ['approvers'])).toBe(
      AuthorizeResult.ALLOW,
    );
    expect(await decision('chaski.promotion.request', ['operations'])).toBe(
      AuthorizeResult.ALLOW,
    );
    expect(await decision('chaski.secret.rotate', ['viewers'])).toBe(
      AuthorizeResult.DENY,
    );
  });
  it('fails closed for unknown permissions, guests and unrecognized groups', async () => {
    expect(await decision('unknown.read', ['operations'])).toBe(
      AuthorizeResult.DENY,
    );
    expect(await decision('catalog.entity.read', [])).toBe(
      AuthorizeResult.DENY,
    );
    expect(await decision('catalog.entity.read', ['admin'])).toBe(
      AuthorizeResult.DENY,
    );
    expect(await decision('catalog.entity.create', ['operations'])).toBe(
      AuthorizeResult.DENY,
    );
    expect(
      (
        await policy.handle({
          permission: createPermission({
            name: 'catalog.entity.read',
            attributes: { action: 'read' },
          }),
        })
      ).result,
    ).toBe(AuthorizeResult.DENY);
  });
});
