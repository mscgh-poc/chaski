# Fuentes y compatibilidad

Consulta realizada el 29 de noviembre de 2026 (hora de Lima). Las decisiones de arquitectura son propuestas para Chaski; no atribuirlas como recomendaciones obligatorias del proyecto Backstage. Al implementar, el checkout y sus archivos versionados prevalecen para compatibilidad.

## Repositorio inspeccionado mediante GitHub

- [Backstage](https://github.com/backstage/backstage).
- [README](https://github.com/backstage/backstage/blob/master/README.md): framework de portal, catálogo, templates, TechDocs; licencia Apache-2.0 indicada por el proyecto.
- [package.json raíz](https://github.com/backstage/backstage/blob/master/package.json): workspaces, scripts, engines y packageManager.
- [App](https://github.com/backstage/backstage/blob/master/packages/app/package.json) y [backend](https://github.com/backstage/backstage/blob/master/packages/backend/package.json): aplicaciones de ejemplo del monorepo.
- [Arranque backend](https://github.com/backstage/backstage/blob/master/packages/backend/src/index.ts): módulos registrados y policy allow-all en la aplicación de ejemplo observada.

En la consulta se observó la cabeza de `master` `3e7b88dd5439be33672b146831f49c8d5a98b3da`. Las lecturas de archivos se hicieron sobre `master`, no como descarga atómica de ese commit. Blob del package.json raíz observado: `0dfb5907a0b89bf5efd446a62cdb86d63820a9ec`. Se observaron `example-app`, `example-backend`, versión raíz `1.58.0-next.0` y Yarn `4.18.1`. Son datos de contexto, **no instrucciones para actualizar ni promesas sobre el clon del usuario**. H00 debe consultar nuevamente los archivos locales y fijar su baseline.

## Documentación oficial consultada

| Fuente | Uso en el plan |
|---|---|
| [Getting Started Backstage](https://backstage.io/docs/getting-started/) | Diferenciar aplicación Backstage de repositorio completo del framework |
| [Backend System](https://backstage.io/docs/backend-system/) | Plugins, módulos, servicios e integración del backend |
| [Software Templates](https://backstage.io/docs/features/software-templates/) | Flujo Scaffolder y generación de componentes |
| [Built-in actions](https://backstage.io/docs/features/software-templates/builtin-actions/) | Preferir módulo GitHub y acciones existentes |
| [Permissions](https://backstage.io/docs/permissions/overview/) | Autorización granular e integración de políticas |
| [OIDC provider](https://backstage.io/docs/auth/oidc/) | Configurar proveedor, resolver identidad y adaptar al frontend detectado |
| [GitHub webhook troubleshooting](https://docs.github.com/en/webhooks/testing-and-troubleshooting-webhooks/troubleshooting-webhooks) | `localhost` no es destino GitHub accesible; elegir polling saliente |
| [Azure Functions local](https://learn.microsoft.com/en-us/azure/azure-functions/functions-develop-local) | Runtime local y restricciones según triggers/bindings |
| [kind quick start](https://kind.sigs.k8s.io/docs/user/quick-start/) | Kubernetes local y carga de imágenes |
| [ZAP Baseline](https://www.zaproxy.org/docs/docker/baseline-scan/) | Distinguir escaneo pasivo y reglas de FAIL/WARN |
| [ZAP API Scan](https://www.zaproxy.org/docs/docker/api-scan/) | Escaneo activo de API y formato OpenAPI |

## Reglas al consultar documentación durante la implementación

Comprobar que la guía corresponde al mismo sistema frontend/backend y versión. No instalar una dependencia `@backstage/*` de versión arbitraria en un workspace con resolución `workspace:*`. Verificar acción disponible y su schema antes de escribir template. No afirmar disponibilidad de protección GitHub, Sonar PR analysis o bindings locales sin validar la cuenta/edición/runtime reales.

Los comandos `chaski:*`, rutas API Chaski, estados y esquemas de este paquete son especificación propia, no APIs oficiales existentes. Las herramientas que se elijan en cada hito deben fijarse en un inventario local de versiones y digests.
