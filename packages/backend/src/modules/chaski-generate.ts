import {
  coreServices,
  createBackendModule,
  resolvePackagePath,
} from '@backstage/backend-plugin-api';
import { catalogServiceRef } from '@backstage/plugin-catalog-node';
import {
  createTemplateAction,
  scaffolderActionsExtensionPoint,
} from '@backstage/plugin-scaffolder-node';
import { promises as fs } from 'node:fs';
import path from 'node:path';

export type ServiceInput = {
  name: string;
  description: string;
  owner: string;
  system: string;
  visibility: string;
  runtime: string;
};

export function validateService(input: ServiceInput, ownership: string[]) {
  if (
    !/^chaski-[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(input.name) ||
    input.name.length > 48
  ) {
    throw new Error(
      'Nombre inválido: usa chaski- y un slug de hasta 48 caracteres.',
    );
  }
  if (
    !input.description.trim() ||
    input.description.length > 200 ||
    [...input.description].some(character => character.charCodeAt(0) < 32)
  ) {
    throw new Error(
      'Descripción inválida: entre 1 y 200 caracteres, sin controles.',
    );
  }
  if (
    ![
      'group:default/chaski-development',
      'group:default/chaski-operations',
    ].includes(input.owner) ||
    !ownership.includes(input.owner)
  ) {
    throw new Error(
      'Solo puedes crear servicios de un grupo propio autorizado.',
    );
  }
  if (
    input.system !== 'system:default/chaski-demo' ||
    input.runtime !== 'node24' ||
    input.visibility !== 'private'
  ) {
    throw new Error(
      'Sistema, runtime o visibilidad fuera del perfil permitido.',
    );
  }
}

export const chaskiGenerateModule = createBackendModule({
  pluginId: 'scaffolder',
  moduleId: 'chaski-generate',
  register(env) {
    env.registerInit({
      deps: {
        actions: scaffolderActionsExtensionPoint,
        userInfo: coreServices.userInfo,
        catalog: catalogServiceRef,
      },
      async init({ actions, userInfo, catalog }) {
        actions.addActions(
          createTemplateAction({
            id: 'chaski:service:generate',
            description:
              'Genera un microservicio local para un grupo propio; no publica en GitHub.',
            schema: {
              input: {
                name: z => z.string(),
                description: z => z.string(),
                owner: z => z.string(),
                system: z => z.string(),
                runtime: z => z.string(),
                visibility: z => z.string(),
              },
              output: { directory: z => z.string() },
            },
            async handler(ctx) {
              const credentials = await ctx.getInitiatorCredentials();
              const identity = await userInfo.getUserInfo(credentials);
              validateService(ctx.input, identity.ownershipEntityRefs);
              for (const ref of [ctx.input.owner, ctx.input.system]) {
                if (!(await catalog.getEntityByRef(ref, { credentials })))
                  throw new Error('Owner o sistema no existe en el catálogo.');
              }
              if (!/^[a-zA-Z0-9-]+$/.test(ctx.task.id))
                throw new Error('Identificador de tarea inválido.');
              const root = resolvePackagePath(import.meta.url, '../../chaski');
              const destination = path.join(
                root,
                'runtime/generated',
                ctx.task.id,
              );
              await ctx.checkpoint({
                key: 'generate-service-v1',
                fn: async () => {
                  await fs.mkdir(destination, { recursive: true });
                  await fs.cp(
                    path.join(root, 'templates/microservice/skeleton'),
                    destination,
                    {
                      recursive: true,
                      filter: source =>
                        !['node_modules', '.yarn', 'dist', 'coverage'].includes(
                          path.basename(source),
                        ),
                    },
                  );
                  const packageFile = path.join(destination, 'package.json');
                  const pkg = JSON.parse(
                    await fs.readFile(packageFile, 'utf8'),
                  );
                  pkg.name = ctx.input.name;
                  pkg.description = ctx.input.description;
                  await fs.writeFile(
                    packageFile,
                    `${JSON.stringify(pkg, null, 2)}\n`,
                  );
                  const lockFile = path.join(destination, 'yarn.lock');
                  const lock = await fs.readFile(lockFile, 'utf8');
                  await fs.writeFile(
                    lockFile,
                    lock.replaceAll(
                      'chaski-service@workspace:.',
                      `${ctx.input.name}@workspace:.`,
                    ),
                  );
                  // JSON is valid YAML and preserves untrusted descriptions as data.
                  await fs.writeFile(
                    path.join(destination, 'catalog-info.yaml'),
                    JSON.stringify(
                      {
                        apiVersion: 'backstage.io/v1alpha1',
                        kind: 'Component',
                        metadata: {
                          name: ctx.input.name,
                          description: ctx.input.description,
                        },
                        spec: {
                          type: 'service',
                          lifecycle: 'experimental',
                          owner: ctx.input.owner,
                          system: ctx.input.system,
                        },
                      },
                      null,
                      2,
                    ),
                  );
                  await fs.writeFile(
                    path.join(destination, 'chaski-generation.json'),
                    JSON.stringify(
                      {
                        version: 1,
                        taskId: ctx.task.id,
                        createdBy: identity.userEntityRef,
                        owner: ctx.input.owner,
                        source: 'REAL_LOCAL',
                        publication: 'PENDING_H04',
                      },
                      null,
                      2,
                    ),
                  );
                  return { directory: destination };
                },
              });
              ctx.output('directory', destination);
              ctx.logger.info(
                'Servicio generado localmente; publicación pendiente H04.',
              );
            },
          }),
        );
      },
    });
  },
});
