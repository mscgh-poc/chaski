import {
  coreServices,
  createBackendModule,
} from '@backstage/backend-plugin-api';
import {
  AuthorizeResult,
  isPermission,
} from '@backstage/plugin-permission-common';
import {
  actionExecutePermission,
  taskReadPermission,
  taskCancelPermission,
} from '@backstage/plugin-scaffolder-common/alpha';
import {
  createScaffolderActionConditionalDecision,
  createScaffolderTaskConditionalDecision,
  scaffolderActionConditions,
  scaffolderTaskConditions,
} from '@backstage/plugin-scaffolder-backend/alpha';
import type { PermissionPolicy } from '@backstage/plugin-permission-node';
import { policyExtensionPoint } from '@backstage/plugin-permission-node/alpha';

const roles = {
  developer: 'group:default/chaski-development',
  operator: 'group:default/chaski-operations',
  approver: 'group:default/chaski-approvers',
  viewer: 'group:default/chaski-viewers',
};

// Names are authoritative; caller-supplied action attributes never grant access.
const reads = new Set([
  'catalog.entity.read',
  'techdocs.entity.read',
  'scaffolder.template.parameter.read',
  'scaffolder.template.step.read',
]);
const permissions: Record<string, string[]> = {
  'scaffolder.task.create': [roles.developer, roles.operator],
  'chaski.service.create': [roles.developer, roles.operator],
  'chaski.run.create': [roles.developer, roles.operator],
  'chaski.fix.request': [roles.developer, roles.operator],
  'chaski.deploy.dev': [roles.developer, roles.operator],
  'chaski.promotion.request': [roles.operator],
  'chaski.promotion.approve': [roles.approver],
  'chaski.rollback.execute': [roles.operator],
  'chaski.campaign.create': [roles.operator],
  'chaski.secret.rotate': [roles.operator],
};

export class ChaskiPolicy implements PermissionPolicy {
  async handle(...[request, user]: Parameters<PermissionPolicy['handle']>) {
    const refs = user?.info.ownershipEntityRefs ?? [];
    const knownUser =
      Boolean(user?.info.userEntityRef) &&
      Object.values(roles).some(role => refs.includes(role));
    if (
      knownUser &&
      (isPermission(request.permission, taskReadPermission) ||
        isPermission(request.permission, taskCancelPermission))
    ) {
      return createScaffolderTaskConditionalDecision(
        request.permission,
        scaffolderTaskConditions.isTaskOwner({
          createdBy: [user!.info.userEntityRef],
        }),
      );
    }
    if (
      knownUser &&
      isPermission(request.permission, actionExecutePermission) &&
      [roles.developer, roles.operator].some(role => refs.includes(role))
    ) {
      return createScaffolderActionConditionalDecision(
        request.permission,
        scaffolderActionConditions.hasActionId({
          actionId: 'chaski:service:generate',
        }),
      );
    }
    const allowed =
      knownUser &&
      (reads.has(request.permission.name) ||
        (permissions[request.permission.name] ?? []).some(role =>
          refs.includes(role),
        ));
    return { result: allowed ? AuthorizeResult.ALLOW : AuthorizeResult.DENY };
  }
}

export const chaskiPolicyModule = createBackendModule({
  pluginId: 'permission',
  moduleId: 'chaski-rbac',
  register(env) {
    env.registerInit({
      deps: { policy: policyExtensionPoint, logger: coreServices.logger },
      async init({ policy, logger }) {
        const implementation = new ChaskiPolicy();
        policy.setPolicy({
          async handle(request, user) {
            const decision = await implementation.handle(request, user);
            logger.info('Chaski authorization decision', {
              actor: user?.info.userEntityRef ?? 'anonymous',
              permission: request.permission.name,
              decision: decision.result,
            });
            return decision;
          },
        });
      },
    });
  },
});
