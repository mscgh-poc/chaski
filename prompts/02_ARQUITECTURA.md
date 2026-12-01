# Arquitectura decidida

> Política vigente D017: el usuario prioriza una demo económica con simulaciones explícitas (SIMULATED), sin Sonar ni runner propio en GitHub. Esta decisión sustituye las restricciones anteriores contra simulación y los requisitos de scanners/runner reales del perfil demo. Se conservan las integraciones reales gratuitas; una simulación nunca aprueba un gate real ni autoriza despliegues reales. Consultar estado/DECISIONES.md y AGENTS.md.

## Principio: extender Backstage, aislar la ejecución

Backstage proporciona el frontend React y el backend Node/TypeScript. Chaski agrega un plugin de interfaz, un plugin backend de dominio, un módulo de Scaffolder, contratos comunes y un runner de trabajos locales. Los seis módulos del informe son responsabilidades internas, no seis despliegues obligatorios.

```mermaid
flowchart TD
  U["Desarrollador / Operador"] --> P["Backstage · Portal Chaski"]
  P --> B["Backend Chaski · API y políticas"]
  B --> D["PostgreSQL · eventos y operaciones"]
  B --> G["GitHub · repos y PR"]
  R["Runner local · trabajos aislados"] --> B
  R --> K["kind · dev / qa / prod-local"]
  R --> E["Evidencias locales"]
  I["Keycloak local"] --> P
```

El runner solicita jobs al backend, ejecuta pasos predeterminados y reporta resultados autenticados. No recibe una cadena shell libre de la UI. El backend web no monta el socket Docker. El runner host puede controlar Docker/kind; se limita a los repositorios de demostración autorizados y no se presenta como un sandbox de seguridad para código hostil multiusuario.

## Distribución de código objetivo

Las rutas son el diseño esperado; H00 confirma las reales antes de escribir.

| Ruta desde la raíz | Responsabilidad |
|---|---|
| `packages/app/` | Aplicación Backstage existente: branding, navegación y registro de plugin |
| `packages/backend/` | Arranque Backstage: Auth, Catalog, Permissions, Scaffolder y Chaski |
| `plugins/chaski/` | Pantallas y pestañas de entidad; componentes de UI compatibles con checkout |
| `plugins/chaski-backend/` | Engine, Guard, Fix, Deploy, Metrics y operaciones de dominio |
| `plugins/scaffolder-backend-module-chaski/` | Acciones propias, validación y bootstrap idempotente |
| `packages/chaski-common/` | Esquemas, estados, eventos, permisos y tipos compartidos |
| `packages/chaski-runner/` | Proceso Node/TS que reclama jobs y controla herramientas locales |
| `chaski/templates/` | Tres skeletons de referencia y sus versiones |
| `chaski/catalog/` | Entidades locales semilla: User, Group, System, Component, API, Resource |
| `chaski/infra/` | Compose, kind, Helm, identidad y recursos locales |
| `chaski/policies/` | Reglas del gate, mapeos de severidad, OPA y límites de Fix |
| `chaski/scripts/` | Doctor, inicio, limpieza acotada, demo y exportación |
| `chaski/fixtures/` | Casos deliberadamente vulnerables y eventos de prueba identificados |
| `chaski/docs/` | Operación, ADR y documentación de usuario implementada |
| `chaski/runtime/` | Checkouts, bases auxiliares, desired-state Git y cachés; ignorado en Git |
| `chaski/evidence/` | Reportes reales y paquetes de evidencia; ignorado en Git |
| `prompts/` | Esta especificación y memoria de implementación |

## Repositorio upstream y APIs

Se observó `packages/app` con nombre `example-app` y `packages/backend` con nombre `example-backend`. No renombrarlos en masa. H00 detecta si el usuario tiene ese monorepo o una app creada con create-app. Si es upstream, integrar Chaski en sus aplicaciones existentes, deshabilitando por configuración/registros los ejemplos externos que impidan arranque local, sin borrar plugins del framework.

No modificar core de Backstage salvo necesidad demostrada y ADR. No introducir una app anidada con otro lockfile como atajo. Si el monorepo hace inviable la máquina, documentar medición y proponer como alternativa una app consumidora; cambiar ese alcance requiere decisión del usuario.

El backend usa `createBackendPlugin`, servicios core, routers y servicios de permisos compatibles con el checkout. El módulo Scaffolder usa los puntos de extensión disponibles. Las acciones GitHub estándar se prefieren a una reimplementación; una acción Chaski orquesta sus pasos y recuperaciones. El frontend usa el sistema detectado, no presupone que ejemplos legacy funcionarán.

## Persistencia y trabajo asíncrono

Una instancia PostgreSQL local con bases/usuarios separados para Backstage, Keycloak si se usa persistencia SQL y Chaski. Chaski obtiene su acceso a través del servicio de base de datos del plugin y migraciones compatibles (Knex si corresponde). No compartir tablas internas de Catalog ni consultar directamente la base de otro plugin.

Engine almacena un evento y su outbox en la misma transacción. Un consumidor obtiene un lease, ejecuta un handler y persiste resultado. PostgreSQL basta para la cola de este prototipo. No añadir Redis/Kafka solo por usar EDA. Semántica **at-least-once + efectos idempotentes**, no prometer exactly-once.

Los runners reclaman trabajos con token y capacidades registradas. Los leases tienen vencimiento y heartbeat. Al vencer, Engine reconcilia si hubo efecto externo antes de reintentar. Resultado y logs van ligados a jobId, attempt, SHA y fencing token para rechazar respuestas tardías.

## CI y GitHub

El backend consulta solo repos registrados del owner permitido cada 30–60 segundos, con cursor persistente, ETag cuando aplique, paginación, backoff y límites. Convierte cambios observados en eventos del dominio. Esto funciona detrás de NAT. Un endpoint de webhook con validación HMAC puede añadirse como entrada alternativa probada localmente, pero no se configura un webhook GitHub a `localhost`.

Los jobs se ejecutan mediante el runner Chaski. GitHub recibe un commit status estable `chaski/quality-gate` referido al SHA del PR. Los estados parciales de jobs viven en Chaski; evitar inventar que un PAT puede usar todas las APIs de Checks. Configurar branch protection/Rulesets cuando el plan y permisos lo permitan; verificar lectura. Sin protección verificada, la UI dice «gate calculado; bloqueo de merge en GitHub NO VERIFICADO».

## CD y GitOps

H08 crea un repositorio Git local dedicado al estado deseado bajo `chaski/runtime/gitops/` con remote bare local y working copy del reconciliador. Los manifiestos renderizados y digests validados se confirman en Git; los eventos de aprobación apuntan a ese commit. El reconciliador observa commits y aplica el estado a kind; reporta estado observado y drift. No afirmar GitOps si solo se invoca Helm desde un botón sin repositorio y reconciliación.

Una promoción reutiliza el mismo artefacto por digest. Para simplificar, cargar imágenes en kind y referenciar su digest local verificable; H08 prueba el mecanismo concreto. Si se utiliza registro local, documentar direccionamiento desde host y nodos kind y conservar digest OCI. Nunca reconstruir silenciosamente otra imagen al promover.

Argo CD puede sustituir al reconciliador en una extensión; no es dependencia del núcleo. Rollback revierte estado deseado mediante nuevo commit y reconcilia. La base de datos de un servicio no se revierte automáticamente por cambiar una imagen.

## Decisiones de arquitectura iniciales

| Decisión | Motivo | Consecuencia |
|---|---|---|
| Backend modular + runner separado | Reducir complejidad y separar ejecución | API autenticada entre procesos |
| PostgreSQL como outbox/cola | Menos infraestructura local | Reintentos, leases y deduplicación propios |
| Polling GitHub | No túnel ni backend público | Latencia medida, no webhooks instantáneos |
| kind y namespaces | Kubernetes real con un solo equipo | No aislamiento empresarial entre ambientes |
| Keycloak local | Roles y usuarios verificables sin nube | Un contenedor adicional |
| Semgrep obligatorio / Sonar opcional | Gate viable en hardware moderado | Declarar cobertura funcional del perfil |
| Ollama opcional + fixture separado | IA posible sin API cloud | No declarar IA real cuando corre un parche prefijado |
