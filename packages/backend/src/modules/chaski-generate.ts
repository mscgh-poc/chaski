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
  archetype?: string;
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
    input.archetype &&
    !['microservice', 'apiops', 'function'].includes(input.archetype)
  ) {
    throw new Error('Arquetipo fuera del perfil permitido.');
  }
  if (
    input.system !== 'system:default/chaski-demo' ||
    input.runtime !== 'node24' ||
    input.visibility !== 'public'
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
        auth: coreServices.auth,
        discovery: coreServices.discovery,
      },
      async init({ actions, userInfo, catalog, auth, discovery }) {
        actions.addActions(
          createTemplateAction({
            id: 'chaski:service:generate',
            description:
              'Genera un microservicio de un grupo propio y permite publicación pública recuperable.',
            schema: {
              input: {
                archetype: z => z.string().optional(),
                name: z => z.string(),
                description: z => z.string(),
                owner: z => z.string(),
                system: z => z.string(),
                runtime: z => z.string(),
                visibility: z => z.string(),
                publish: z => z.boolean().optional(),
                idempotencyKey: z => z.string().optional(),
              },
              output: {
                directory: z => z.string(),
                publication: z => z.string(),
              },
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
              const archetype = ctx.input.archetype ?? 'microservice';
              await ctx.checkpoint({
                key: 'generate-service-v1',
                fn: async () => {
                  await fs.mkdir(destination, { recursive: true });
                  await fs.cp(
                    path.join(root, `templates/${archetype}/skeleton`),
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
                  try {
                    const lock = await fs.readFile(lockFile, 'utf8');
                    await fs.writeFile(
                      lockFile,
                      lock.replaceAll(
                        'chaski-service@workspace:.',
                        `${ctx.input.name}@workspace:.`,
                      ),
                    );
                  } catch {
                    // APIOps and Function skeletons run on Node built-ins without a Yarn lockfile.
                  }
                  // JSON is valid YAML and preserves untrusted descriptions as data.
                  const componentEntity: Record<string, unknown> = {
                    apiVersion: 'backstage.io/v1alpha1',
                    kind: 'Component',
                    metadata: {
                      name: ctx.input.name,
                      description: ctx.input.description,
                    },
                    spec: {
                      type: archetype === 'function' ? 'function' : 'service',
                      lifecycle: 'experimental',
                      owner: ctx.input.owner,
                      system: ctx.input.system,
                      ...(archetype === 'apiops'
                        ? { providesApis: [`${ctx.input.name}-api`] }
                        : {}),
                    },
                  };
                  const catalogContent =
                    archetype === 'apiops'
                      ? `${JSON.stringify(componentEntity, null, 2)}\n---\n${JSON.stringify(
                          {
                            apiVersion: 'backstage.io/v1alpha1',
                            kind: 'API',
                            metadata: {
                              name: `${ctx.input.name}-api`,
                              description: ctx.input.description,
                            },
                            spec: {
                              type: 'openapi',
                              lifecycle: 'experimental',
                              owner: ctx.input.owner,
                              system: ctx.input.system,
                              definition: { $text: './openapi.json' },
                            },
                          },
                          null,
                          2,
                        )}\n`
                      : JSON.stringify(componentEntity, null, 2);
                  await fs.writeFile(
                    path.join(destination, 'catalog-info.yaml'),
                    catalogContent,
                  );
                  await fs.writeFile(
                    path.join(destination, 'chaski-generation.json'),
                    JSON.stringify(
                      {
                        version: 1,
                        archetype,
                        taskId: ctx.task.id,
                        createdBy: identity.userEntityRef,
                        owner: ctx.input.owner,
                        source: 'REAL_LOCAL',
                        publication: 'LOCAL_GENERATION',
                        visibility: ctx.input.visibility,
                      },
                      null,
                      2,
                    ),
                  );
                  return { directory: destination };
                },
              });
              ctx.output('directory', destination);
              if (ctx.input.publish) {
                if (!ctx.input.idempotencyKey)
                  throw new Error('Publicar requiere una clave idempotente.');
                const { token } = await auth.getPluginRequestToken({
                  onBehalfOf: credentials,
                  targetPluginId: 'chaski',
                });
                const base = await discovery.getBaseUrl('chaski');
                const headers = {
                  authorization: `Bearer ${token}`,
                  'content-type': 'application/json',
                  'Idempotency-Key': ctx.input.idempotencyKey,
                };
                const reserve = await fetch(`${base}/bootstrap/reservations`, {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({
                    name: ctx.input.name,
                    groupOwner: ctx.input.owner,
                  }),
                });
                if (!reserve.ok)
                  throw new Error(
                    `Reserva rechazada (HTTP ${reserve.status}). Revisa nombre, permisos y clave.`,
                  );
                const { operation } = await reserve.json();
                if (operation.visibility !== ctx.input.visibility)
                  throw new Error(
                    'La operación anterior tiene otra visibilidad. Usa otro nombre y clave para una nueva demo pública.',
                  );
                const publication = await fetch(
                  `${base}/bootstrap/reservations/${operation.id}/publish`,
                  {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({ taskId: ctx.task.id }),
                  },
                );
                if (!publication.ok)
                  throw new Error(
                    `Publicación ${operation.id} interrumpida (HTTP ${publication.status}). Repite con la misma clave para recuperar.`,
                  );
                const result = await publication.json();
                ctx.output(
                  'publication',
                  `Repositorio: ${result.remoteUrl}; SHA: ${result.commitSha}; operación: ${result.id}`,
                );
              } else {
                ctx.output(
                  'publication',
                  'Generado localmente; sin publicación GitHub.',
                );
              }
              ctx.logger.info(
                'Generación completada. Consulta el resultado de publicación de la tarea.',
              );
            },
          }),
        );
      },
    });
  },
});
