# Historial de sesiones de implementación

## Formato de entrada

### S011 · Perfil demo D017 conectado

- Laboratorio en portal: escenarios success/failure/error, origen SIMULATED, sin scanners, status GitHub ni despliegue. PostgreSQL, claves idempotentes y conflicto 409.
- Bundles report.json/summary.txt sellados; hash externo en DB y auditoría transaccional encadenada de creación. API verifica integridad/alcance; UI descarga manifiesto JSON etiquetado.
- simulation-smoke OIDC real: tres escenarios, replay, integridad y descarga UI pasan; viewer ejecución 403 y lectura ajena 404. Evidencia H06-demo/runs.json. Primer intento expiró durante compilación; repetición tras arranque pasó.
- 43 pruebas backend y TypeScript pasan. Lint sin errores, con advertencia Supertest en prueba webhook. H06 demo cumplido; H07 parcial: faltan ZIP, verificador externo de auditoría, retención y prueba de reinicio.

### S010 · 2026-11-30 · Continuidad hasta H07 en curso

- H04: PR real https://github.com/mscgh-poc/chaski-demo-items-free/pull/1 y commit status chaski/capability-probe verificados, sin merge ni quality gate ficticio. Repositorios/protección consultables en portal y API con alcance de identidad.
- H05: migraciones, eventos/outbox transaccionales, jobs de contrato, leases/heartbeat/fencing, DLQ/reintento operador, historial, poller paginado/ETag/backoff y webhook HMAC sobre bytes crudos. Scheduler real conectado; nunca se enumeran repos ajenos.
- Se recuperó Docker apagado y se levantaron PostgreSQL/Keycloak/backend. engine-smoke real pasó: PR detectado, job SUCCEEDED, protección/actividad en UI y viewer sin acceso a eventos ajenos. Evidencia H05-real/engine.json.
- Backend plugin 41 pruebas / 11 suites y TypeScript pasan. Incluyen almacenamiento persistente/reconexión, duplicados, leases vencidos, SHA antiguo, HMAC, política fail-closed y alteración/traversal de evidencias. Fixtures identificadas; no son scans reales.
- H06 solo tiene evaluador de política probado; falta runner y escáneres. H07 solo tiene core de sellado/manifest/hash/verificador probado; faltan DB, auditoría, ZIP, permisos/UI y retención. No declarar H06/H07 terminados.
- No existe bloqueo externo pendiente de decisión del usuario. El objetivo solicitado sigue siendo terminar hasta H07; siguiente trabajo H05 verificaciones reales restantes y H06.1.

### S009 · 2026-11-30 · Política Free Tier y demo pública

- D016/AGENTS.md persistentes para todos los hitos: prioridad gratuita, sin simulaciones de producto, documentación junto con código y visibilidad principal conservada.
- Migración conserva private en reservas antiguas; nuevas reservas public. Template/validación/publicador/scripts sincronizados. Rechazo de credenciales detectadas antes de llamadas remotas. Pruebas de visibilidad histórica, conflictos remotos y secretos.
- Demo pública real mscgh-poc/chaski-demo-items-free; operación e6e9f3e2-35cd-4396-8606-d6701e3f039d; SHA f0b23029a22a69019b18e5442b14e79da01b8398. Catalog 200 y replay desde formulario real con mismo SHA. Ningún repo existente cambió visibilidad; consulta del principal confirma public.
- CLI protect-demo: regla gratuita creada y leída por GET, VERIFIED. Una aprobación, stale reviews descartadas, admins sujetos, force-push/borrado denegados. B005 resuelto mediante alternativa gratuita; calidad sigue PENDING_H06.
- Backend 24/24, plugin 21/21, TypeScript y lint backend/plugin pasan. Fuentes públicas descargadas: install immutable/build, 6 pruebas y 100% cobertura de lógica HTTP; tres endpoints HTTP 200. Migración PostgreSQL comprobada: operación histórica conserva private/SHA. Evidencia H04-free. No se fusionan PR ni se publican aprobados ficticios.
- Pendiente: H04.1 escritura PR/status; H04.3 conectar consulta de protección por operación al portal. H04 se mantiene PARCIAL, sin bloqueo de pago.

### S008 · 2026-11-30 · H04 publicación real

- Token del usuario aprobado y verificado: identidad/membresía admin activa; backend actualizado a IDENTITY_VERIFIED.
- Publicador recuperable conectado a Scaffolder: migración, fases durables, lock PostgreSQL, fuentes acotadas, protección de repos ajenos, SHA/URL y registro Catalog. La acción estándar publish:github se sustituye explícitamente por adapter API Git recuperable (D015).
- Repo privado real mscgh-poc/chaski-demo-items-h04; operación d6fe8ee3-6873-4ebf-b7ea-03909c1950bf; SHA b27d06f54ba951cf768140042213269b1a9f3426. Dos tareas Scaffolder retornaron mismo ID/SHA; Catalog 200 con owner/system correctos.
- Formulario real con Playwright/OIDC verificado después de reiniciar infraestructura/backend: misma clave recupera publicación y muestra URL/SHA, sin crear otro repo. En la continuación se repitieron backend 24/24 y TypeScript, ambos código 0.
- Plugin backend 18/18; backend 24/24; TypeScript y lint pasan. Fixtures prueban timeout tras crear repo, fallo de Catalog/reanudación, repo ajeno y cambio de fuentes. Fuentes descargadas de GitHub: install immutable/build y 6 pruebas pasan; 100% cobertura lógica HTTP; tres endpoints HTTP 200.
- Protección privada consultada: 403 por plan GitHub. Estado UNAVAILABLE y alternativas en bloqueante/02_PROTECCION_RAMA.md. No se cambió visibilidad, no se fusionaron PR ni se publicó check de calidad. PR/status de escritura aún no probados.
- Evidencia en chaski/evidence/dev-sessions/H04-real; manual chaski/docs/publicacion-github.md. H04 sigue PARCIAL por los límites registrados.

### S007 · 2026-11-30 · H04.2.a

- Usuario confirmó organización mscgh-poc y repositorio plataforma mscgh-poc/chaski; conector y origin coinciden. HEAD recibido e2d51e6 incluye cambios anteriores de frontend.
- Configurados owner/prefijo, migración bootstrap_operation y API/CLI de reservas. Índices únicos, idempotencia/hash, propiedad por actor/grupo, replay y conflictos 409; resultado indica publicación pendiente.
- Plugin backend 14/14 pruebas, TypeScript y lint pasan. Incluye reconexión SQLite persistente y concurrencia; no son pruebas de publicación real.
- Credencial de runtime ausente; instrucciones en bloqueante/01_GITHUB_MSCGH.md. Sin commits ni escrituras remotas. H04 sigue PARCIAL.
- Verificación real adicional: Docker Desktop recuperado, PostgreSQL/Keycloak healthy, backend iniciado. Dos ejecuciones CLI con OIDC real devolvieron operación d76cab76-eeac-4f59-8faf-aeee363e8296; primera replayed=false, segunda true. Reserva persistida en PostgreSQL, published=false. Evidencia S007 local. Reinicio de persistencia probado en SQLite, no se reinició PostgreSQL en esta sesión.


### Snnn · Fecha · Hxx.y

- Objetivo de esta sesión:
- Cambios concretos:
- Archivos relevantes:
- Comandos/verificaciones y resultado:
- Evidencia:
- No ejecutado y por qué:
- Decisiones/bloqueos:
- Siguiente subtarea y contexto mínimo:

Mantener una entrada breve y útil para retomar; no copiar logs completos ni todo el diff.

### S001 · 2026-11-29 · H00

- Objetivo: diagnosticar la primera versión local antes de implementar producto.
- Cambios concretos: diagnóstico de checkout/equipo/integración; estado persistente actualizado.
- Archivos relevantes: `chaski/docs/diagnostico-inicial.md`, `prompts/estado/ESTADO.md`, `BLOQUEOS.md`, `DECISIONES.md`.
- Comandos/verificaciones y resultado: versiones Node/Yarn/Docker/Compose/kubectl/WSL; inventario frontend/backend/config; consultas RAM/disco/puertos/variables (solo nombres). Git no aplica aún: usuario confirma que es primera versión y no se ha subido a GitHub.
- Evidencia: `chaski/docs/diagnostico-inicial.md`.
- No ejecutado y por qué: install/build/test/start; Node 22.17 no satisface engines y no hay node_modules. No se imprimieron valores secretos ni se detuvieron procesos.
- Decisiones/bloqueos: D010; B001 cerrado como contexto inicial, B002/B003 pendientes operativos.
- Siguiente subtarea y contexto mínimo: H01.1; leer `prompts/hitos/H01_BASE_LOCAL.md`, preparar Node compatible, elegir puertos disponibles/configurables y trabajar sobre el scaffold actual.

### S002 · 2026-11-29 · H01.1

- Objetivo: dejar PostgreSQL local y el arranque Chaski preparados con scripts reproducibles.
- Cambios concretos: Compose PostgreSQL persistente/healthcheck; `.env.example`; overlays backend/frontend; doctor, infra-up y launcher que separa secretos; documentación e ignores de runtime/evidencia.
- Archivos relevantes: `chaski/infra/compose.yaml`, `chaski/scripts/`, `app-config*.yaml`, `package.json`, `.env.example`, `chaski/docs/arranque-local.md`.
- Comandos/verificaciones: sintaxis Node/package JSON y YAML código 0; Compose config código 0; `node chaski/scripts/infra-up.mjs` código 0 y PostgreSQL healthy en `127.0.0.1:5433`; doctor infra código 0; doctor base y dev se detienen correctamente por Node/dependencias. Detalles en evidencia.
- Evidencia: `chaski/evidence/dev-sessions/H01.1/verification.md`; volumen `chaski-local_postgres-data` conservado.
- No ejecutado y por qué: instalación, Backstage config:check, app/backend y smoke test; Node v22.17 no cumple engines y no hay `node_modules`.
- Decisiones/bloqueos: D010 perfil local, D011 separación de secretos, D012 PostgreSQL por esquema; B003 puertos resuelto para perfil Chaski; B002 sigue pendiente para iniciar Backstage.
- Siguiente subtarea y contexto mínimo: H01.2; leer su hito y referencias concretas. PostgreSQL ya está activo. No avanzar a H01.3 en esta sesión.

### S003 · 2026-11-29 · H01.2–H01.3

- Objetivo: integrar el portal/backend Chaski y cerrar el arranque y persistencia locales.
- Cambios concretos: plugins frontend/backend generados con el CLI del checkout; portada y marca Chaski; APIs GET de salud/capacidades con consulta real a DB; schema de configuración backend-only; migración y semilla idempotente; módulo permission deny-all temporal y retirada de Scaffolder; plugin Auth guest; smoke reproducible; parada de procesos descendientes corregida para Windows.
- Archivos relevantes: `plugins/chaski*`, `packages/app/src/App.tsx`, `packages/app/src/modules/nav/`, `packages/backend/src/`, `app-config.yaml`, `package.json`, `yarn.lock`, `chaski/scripts/`, `chaski/docs/arranque-local.md`.
- Comandos/verificaciones y resultado: `yarn install --immutable` código 0 (advertencias de peer deps del scaffold); config checks strict/frontend código 0; builds app/backend código 0; tests backend 3/3 y frontend 3/3 con `--ci --watchAll=false --runInBand`; lint backend/frontend plugins y app código 0; doctor código 0; smoke cuatro checks OK. PostgreSQL reiniciado healthy; backend reiniciado; APIs 200 y fila `profile` count=1. `yarn run chaski:dev` arrancó; tras Ctrl+C no quedaron listeners ni procesos Backstage en 3000/7008.
- Evidencia: `chaski/evidence/dev-sessions/H01.2-H01.3/verification.md`.
- No ejecutado: OIDC/RBAC real, contenido de catálogo y Scaffolder funcional; pertenecen a H02/H03. No se hicieron cambios remotos ni se inicializó Git.
- Decisiones/bloqueos: D013 deny-all temporal reemplaza la política allow-all del scaffold; B002 cerrado. No hay bloqueos externos actuales para H02.
- Siguiente subtarea y contexto mínimo: H02.1; leer `prompts/hitos/H02_CATALOGO_Y_ROLES.md` y referencias que indique.

### S004 · 2026-11-30 · H02.1

- Objetivo: incorporar entidades locales navegables y documentación TechDocs de Chaski.
- Cambios concretos: System, grupos, usuarios, Resource, API y Component; catálogo limitado a archivo local; TechDocs construido/publicado localmente; smoke ampliado a relaciones y permisos de lectura.
- Archivos relevantes: `chaski/catalog/`, `app-config.chaski.yaml`, `packages/app/src/App.tsx`, `chaski/scripts/techdocs-build.mjs`, `chaski/scripts/smoke.mjs`.
- Comandos/verificaciones y resultado: config check backend 0; build/lint app 0; `chaski:techdocs:build` 0 y publisher local responde 200; `chaski:smoke` 0 con catálogo, relaciones y DENY para crear.
- Evidencia: `chaski/evidence/dev-sessions/H02.1/verification.md`.
- No ejecutado: login OIDC y prueba de dos sujetos (H02.2); RBAC (H02.3).
- Decisiones/bloqueos: se corrigió D013 para reflejar que la política de invitado permite lecturas y deniega mutaciones; no hay bloqueo externo.
- Siguiente subtarea y contexto mínimo: H02.2.a; Keycloak local con realm exportable, import sin contraseñas y provisionamiento local. Después H02.2.b integra OIDC en Backstage.

### S005 · 2026-11-30 · H02.2–H03.3 y preflight H04.1

- Alcance: el usuario pidió continuar sin limitarse a una subtarea. Se retomaron los cambios OIDC existentes y se preservó el árbol sucio; sin commit/push.
- H02: Keycloak aprovisionado repetidamente; corregidos ApiRef y extensión SignIn que dejaban UI vacía; cuatro logins/logouts reales; RBAC por nombres, permisos desconocidos DENY, acciones Scaffolder limitadas al generador y tareas visibles solo al creador. Logs de decisiones sin tokens.
- H03: skeleton Fastify/TypeScript, OpenAPI, lockfile, pruebas y cobertura, Dockerfile no root, chart Helm con opciones; template registrado y acción con validación server-side/ownership/checkpoint, salida persistente local. UI completa comprobada; viewer sin enlace de creación y POST 403.
- H04: preflight backend solo operador y CLI con OIDC, pruebas FIXTURE_TEST, redacción y capacidades pendientes. No hay owner/prefijo/token: B004, H04 PARCIAL, ninguna escritura remota.
- Verificación: backend 24/24; plugin backend 10/10; app 1/1; plugin frontend 3/3; workload generado 6/6 y 100% líneas/branches de lógica HTTP. TypeScript, lint app/backend/plugin backend, build app/backend, config strict e instalación immutable código 0. Smoke real OIDC/template/UI, generación repetible, aislamiento de tareas, TechDocs, Docker HTTP/UID1000 y Helm lint/template pasan.
- Evidencia: `chaski/evidence/dev-sessions/H02-H04/verification.md`; guía `chaski/docs/identidad-y-plantillas.md`.
- Límites: cobertura no incluye launcher (probado por Docker); items en memoria; auditoría durable H07 pendiente; no runner/gate/deploy/Fix. Preflight GitHub DISABLED devuelve código 1 esperado.
- Siguiente: H04.1 real tras configurar `.env`; H04.2 bootstrap idempotente y H04.3 protección. No iniciar H05 sin sus dependencias.
