# Estado persistente de implementación

**Fecha:** 2026-11-30.
**Estado:** H00–H03 HECHO; H04 PARCIAL. Owner confirmado `mscgh-poc`, plataforma `mscgh-poc/chaski`, prefijo configurado `chaski-demo-`; falta credencial del backend local.
**Siguiente subtarea:** H04.1 real y H04.2.b publicación/recuperación. Reserva durable H04.2.a implementada con pruebas; guía en `bloqueante/01_GITHUB_MSCGH.md`.
**Checkout:** Backstage 1.57.0; Git ahora existe, rama `main`, HEAD observado `77bf78c`. Se preservaron cambios previos, sin commits ni push de esta sesión.
**Gestor:** Yarn 4.13.0 fijado; Node portátil 24.22.0 en `%LOCALAPPDATA%/Chaski/toolchain/node-v24.22.0/node-v24.22.0-win-x64`. El Node global 22.17 no satisface engines.
**Perfil:** local, PostgreSQL 5433, Keycloak 8080, backend 7008, frontend 3000; secretos solo en `.env` ignorado.

## Tablero de hitos

| Hito | Estado | Evidencia / siguiente paso |
|---|---|---|
| H00 | HECHO | Diagnóstico inicial, sesión S001 |
| H01 | HECHO | Arranque y persistencia, S002–S003 |
| H02 | HECHO | Cuatro identidades OIDC, permisos y pruebas reales, S005 |
| H03 | HECHO | Generación real Scaffolder, build/test/Docker/Helm y UI, S005 |
| H04 | PARCIAL | Owner/prefijo configurados; reserva PostgreSQL con replay comprobada; falta token local y publicación remota, B004 |
| H05 | PENDIENTE | Motor durable y adapter GitHub |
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
| H04.1 | PARCIAL | GET `/api/chaski/github/preflight` solo operador, timeout/redacción y fixtures; estado DISABLED real, no validación GitHub externa |
| H04.2.a | PARCIAL | Reserva durable por API, índices únicos, hash de petición, rol/ownership, replay/409 y persistencia SQLite probados; publicación pendiente |
| H04.2.b–H04.3 | PENDIENTE | Conectar reserva a Scaffolder/publicación, recuperar fallos remotos y verificar protección |

La cobertura del workload mide `src/app.ts`; el launcher se comprueba arrancando Docker. Los items son datos demo en memoria. Los permisos de Fix/promoción/rollback solo son contratos; sus endpoints todavía no existen. Los logs de permisos no sustituyen la auditoría durable de H07.

## Verificación y reproducción

Guía vigente: `chaski/docs/identidad-y-plantillas.md` y `chaski/docs/arranque-local.md`.
Evidencia local: `chaski/evidence/dev-sessions/H02-H04/verification.md`.

- `chaski:identity:smoke`: OIDC, roles, catálogo, POST manual 403, logout y guest deshabilitado.
- `chaski:template:smoke`: generación, ownership ajeno rechazado, tareas privadas, repetición equivalente.
- `chaski:template:ui`: recorrido visual real y ausencia de enlace de creación para viewer.
- `chaski:techdocs:build`: documento generado/leído con OIDC.
- TypeScript, build app/backend, lint backend/plugins y pruebas de autorización/preflight verificadas; detalles en evidencia.
- `chaski:github:preflight`: código 1 esperado mientras esté DISABLED; ninguna capacidad de escritura se presenta como probada.

## Próxima continuación

Leer H04, sesión S007 y `bloqueante/01_GITHUB_MSCGH.md`. Organización `mscgh-poc` y prefijo `chaski-demo-` ya configurados. Completar credencial backend-only en `.env`; el conector GitHub de Codex no la entrega al runtime. Conectar reservas a las acciones GitHub y recuperación por fases; después H04.3 protección. No saltar a H05 para ocultar dependencias pendientes.

No recrear H02/H03 ni eliminar sus artefactos. Los servicios generados y tareas de prueba permanecen en runtime/PostgreSQL; el contenedor de prueba del workload se detuvo conservando la imagen. El estado histórico «sin Git» de S001–S004 corresponde al momento de esas sesiones.
