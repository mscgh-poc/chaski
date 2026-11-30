# Estado persistente de implementación

**Fecha:** 2026-11-30.
**Política permanente:** D016 / AGENTS.md: Free Tier primero, nuevas demos públicas, funcionalidad real y Markdown sincronizado. Repositorio principal sin cambio de visibilidad.
**Trabajo actual:** H04 y H05 cerrados en S010 con la demo pública `chaski-demo-items-s010` (publicación, protección y PR real observado por el motor).
**Estado:** H00–H05 HECHO. Siguiente hito H06 (runner, escáneres y gate por SHA).
**Siguiente subtarea:** H06.1 runner y aislamiento. Leer `prompts/hitos/H06_GUARD_PIPELINE.md` y `chaski/docs/eventos-y-jobs.md`; los jobs `contract.*` son el punto de enganche.
**Checkout:** Backstage 1.57.0; rama `main`, HEAD observado `8f81d93` (S010, clon de otro integrante). Se preservaron cambios previos, sin commits ni push de esta sesión.
**Gestor:** Yarn 4.13.0 fijado; Node portátil 24.22.0 en `%LOCALAPPDATA%/Chaski/toolchain/node-v24.22.0/node-v24.22.0-win-x64`. El Node global 22.17 no satisface engines.
**Perfil:** local, PostgreSQL 5433, Keycloak 8080, backend 7008, frontend 3000; secretos solo en `.env` ignorado.

## Tablero de hitos

| Hito | Estado | Evidencia / siguiente paso |
|---|---|---|
| H00 | HECHO | Diagnóstico inicial, sesión S001 |
| H01 | HECHO | Arranque y persistencia, S002–S003 |
| H02 | HECHO | Cuatro identidades OIDC, permisos y pruebas reales, S005 |
| H03 | HECHO | Generación real Scaffolder, build/test/Docker/Helm y UI, S005 |
| H04 | HECHO | Publicación pública, catálogo ligado al SHA, replay idempotente, PR/status reales y protección PENDING/VERIFIED en portal; S008–S010 |
| H05 | HECHO | Outbox/jobs/leases/DLQ, poller y vista; PR real abierto/actualizado/cerrado tras caída, concurrencia PostgreSQL; S010 |
| H06 | PENDIENTE | Runner, escáneres y gate por SHA |
| H07 | PENDIENTE | Evidencia de producto y auditoría encadenada |
| H08 | PENDIENTE | Kubernetes y GitOps |
| H09 | PENDIENTE | DAST, promociones y rollback |
| H10 | PENDIENTE | Chaski Fix |
| H11 | PENDIENTE | Operaciones |
| H12 | PENDIENTE | Functions y APIOps |
| H13 | PENDIENTE | Métricas |
| H14 | PENDIENTE | Demo integral y entrega |

## Subtareas terminadas y límites

| Subtarea | Estado | Resultado |
|---|---|---|
| H02.1 | HECHO | Catálogo local con relaciones y TechDocs, S004; TechDocs revalidado con OIDC en S005 |
| H02.2.a | HECHO | Realm exportable sin contraseñas, cuatro cuentas, provisionamiento repetible y callbacks locales configurables |
| H02.2.b | HECHO | Login/logout real con Chromium para cuatro sujetos distintos; sin guest, sin fallback fuera del catálogo |
| H02.3 | HECHO | Política por nombre de permiso, roles, acciones Scaffolder limitadas, ownership de tareas/servicios y logs de decisiones; API 401/403 y UI comprobadas |
| H03.1 | HECHO | Fastify/TypeScript, endpoints HTTP, OpenAPI, tests/cobertura, Dockerfile no root y lockfile |
| H03.2 | HECHO | Template registrado; validación backend de slug, owner, sistema, runtime/visibilidad; generación real por developer/operator; formulario UI completo |
| H03.3 | HECHO | Servicio generado instala con lockfile inmutable, compila y pasa 6 pruebas; 100% cobertura de lógica HTTP; Docker HTTP 200/UID1000/read-only; Helm lint/template; repetición equivalente |
| H04.1 | HECHO | IDENTITY_VERIFIED real; creación pública/privada, Contents, Administration, PR borrador #1 y commit status `chaski/capability-probe` VERIFIED en GitHub real (S010); permisos mínimos documentados |
| H04.2 | HECHO | Reserva/publicación durable conectada a Scaffolder, Catalog y replay reales; recuperación de fallos y conflictos con fixtures |
| H04.3 | HECHO | Portal real (S010): PENDING sin regla y VERIFIED tras `protect-demo`, UI y API coinciden; viewer sin tarjeta y API 404. Código publicado compila y pasa 6/6 sin token. `chaski/quality-gate` requerido queda para H06.4 |

| H05.1 | HECHO | Migraciones, outbox transaccional, leases con heartbeat, resultado tardío rechazado, DLQ y reintento autorizado; job viejo SUPERSEDED (T06); concurrencia y duplicados en PostgreSQL real (T05) |
| H05.2 | HECHO | Poller real: baseline, `pr.opened`, `pr.synchronized` con un job por SHA, `pr.closed` reconciliado tras reinicio sin duplicados; ETag/paginación/403/429/red con fixtures; merge solo fixtures (no se fusiona demo) |
| H05.3 | HECHO | Vista de eventos/jobs con correlationId verificada en portal (developer/viewer); webhook HMAC con router real y SQL; sin webhook remoto ni túnel |

La cobertura del workload mide `src/app.ts`; el launcher se comprueba arrancando Docker. Los items son datos demo en memoria. Los permisos de Fix/promoción/rollback solo son contratos; sus endpoints todavía no existen. Los logs de permisos no sustituyen la auditoría durable de H07.

## Verificación y reproducción

Guías vigentes: `chaski/docs/identidad-y-plantillas.md`, `chaski/docs/arranque-local.md` y `chaski/docs/publicacion-github.md`.
Evidencia local: `chaski/evidence/dev-sessions/H04-s010/` (S010, otro equipo), `H04-free/verification.md`, `H04-real/verification.md` (histórica) y `H02-H04/verification.md`, bajo el mismo directorio de sesiones.

- `chaski:identity:smoke`: OIDC, roles, catálogo, POST manual 403, logout y guest deshabilitado.
- `chaski:template:smoke`: generación, ownership ajeno rechazado, tareas privadas, repetición equivalente.
- `chaski:template:ui`: recorrido visual real y ausencia de enlace de creación para viewer.
- `chaski:techdocs:build`: documento generado/leído con OIDC.
- TypeScript, build app/backend, lint backend/plugins y pruebas de autorización/preflight verificadas; detalles en evidencia.
- `chaski:github:preflight`: IDENTITY_VERIFIED, código 0 con la credencial local actual; el preflight solo comprueba identidad/acceso.
- `chaski:github:publish-demo`: publicación pública real y replay de la misma operación/SHA.
- `chaski:github:publish-ui`: formulario real con OIDC, recuperación de la misma operación y URL/SHA visibles; código 0 después de reiniciar servicios.
- `chaski:github:verify-demo`: descarga y comprueba el SHA publicado; build, 6 pruebas y endpoints HTTP del código remoto verificados.
- `chaski:github:capabilities-demo`: PR borrador #1 y commit status de permisos VERIFIED en GitHub real (S010); qualityGate PENDING_H06.
- `chaski:github:repositories-ui`: consulta de protección por operación en el portal con OIDC real (developer PENDING/VERIFIED, viewer 404); S010.
- `chaski:engine:pr-demo` y `chaski:engine:ui`: ciclo real de PR observado por el motor y vista del portal; S010.
- `chaski:github:protect-demo`: regla de main leída por GET, VERIFIED; una aprobación, stale reviews descartadas, administradores sujetos y force-push/borrado denegados. qualityGate PENDING_H06.

## Próxima continuación

Leer H04, S009, D016, `chaski/docs/publicacion-github.md` y `bloqueante/02_PROTECCION_RAMA.md`. Credencial local operativa. Demo pública `mscgh-poc/chaski-demo-items-free`, operación `e6e9f3e2-35cd-4396-8606-d6701e3f039d`, SHA `f0b23029a22a69019b18e5442b14e79da01b8398`. Publicación con adapter API Git recuperable desde Scaffolder (D015). Revisión humana protegida, calidad aún no aprobada. La demo privada S008 y sus artefactos permanecen históricos.

No recrear H02/H03 ni eliminar sus artefactos. Los servicios generados y tareas de prueba permanecen en runtime/PostgreSQL; el contenedor de prueba del workload se detuvo conservando la imagen. El estado histórico «sin Git» de S001–S004 corresponde al momento de esas sesiones.
