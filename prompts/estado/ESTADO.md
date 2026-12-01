# Estado persistente de implementación

**Fecha:** 2026-11-30.
**Política vigente:** D017 / AGENTS.md: demo económica con simulaciones explícitas, sin Sonar ni runner propio en GitHub. Free Tier, demos públicas y Markdown sincronizado. Integraciones reales existentes conservadas; repositorio principal sin cambio de visibilidad.
**Trabajo actual:** alcance autorizado hasta H07, continuidad sin detenerse por subtarea. H05 detecta PR reales y muestra contratos terminados en portal.
**Estado:** H00–H04 HECHO; H05 PARCIAL (motor/poller/UI reales, faltan verificaciones adicionales). H06/H07 PARCIAL: módulos de política e integridad probados, todavía sin pipeline completo ni exportación.
**Siguiente subtarea:** H07: ZIP completo, verificador externo de auditoría, retención y recuperación tras reinicio. H06 demo ya guarda escenarios SIMULATED y descarga manifiestos verificados desde portal; no publica gates reales.
**Checkout:** Backstage 1.57.0; rama `main`, HEAD observado `7fe8435`. Se preservaron cambios previos, sin commits ni push de esta sesión.
**Gestor:** Yarn 4.13.0 fijado; Node portátil 24.22.0 en `%LOCALAPPDATA%/Chaski/toolchain/node-v24.22.0/node-v24.22.0-win-x64`. El Node global 22.17 no satisface engines.
**Perfil:** local, PostgreSQL 5433, Keycloak 8080, backend 7008, frontend 3000; secretos solo en `.env` ignorado.

## Tablero de hitos

| Hito | Estado | Evidencia / siguiente paso |
|---|---|---|
| H00 | HECHO | Diagnóstico inicial, sesión S001 |
| H01 | HECHO | Arranque y persistencia, S002–S003 |
| H02 | HECHO | Cuatro identidades OIDC, permisos y pruebas reales, S005 |
| H03 | HECHO | Generación real Scaffolder, build/test/Docker/Helm y UI, S005 |
| H04 | HECHO | Repo/catálogo/replay, PR/status reales y protección visible en portal; gate real corresponde a H06 |
| H05 | PARCIAL | Outbox/leases/DLQ, poller, HMAC y UI; PR real produjo contrato SUCCEEDED. Validaciones reales restantes pendientes |
| H06 | HECHO (perfil demo D017) | Escenarios SIMULATED persistidos, idempotencia y UI comprobados; pipeline real fuera del perfil |
| H07 | PARCIAL | Sellado, hashes en DB, auditoría de simulaciones y manifiesto con permisos; pendientes ZIP, verificador externo, retención/reinicio |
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
| H04.1 | HECHO | Identidad, creación/Contents, protección, PR #1 y status chaski/capability-probe reales; no es quality-gate |
| H04.2 | HECHO | Reserva/publicación durable conectada a Scaffolder, Catalog y replay reales; recuperación de fallos y conflictos con fixtures |
| H04.3 | HECHO | Demo pública y protección VERIFIED por API y portal con OIDC; emisor/check de calidad pendiente H06 |

La cobertura del workload mide `src/app.ts`; el launcher se comprueba arrancando Docker. Los items son datos demo en memoria. Los permisos de Fix/promoción/rollback solo son contratos; sus endpoints todavía no existen. Los logs de permisos no sustituyen la auditoría durable de H07.

## Verificación y reproducción

Guías vigentes: `chaski/docs/identidad-y-plantillas.md`, `chaski/docs/arranque-local.md` y `chaski/docs/publicacion-github.md`.
Evidencia local: `chaski/evidence/dev-sessions/H04-free/verification.md` (vigente), `H04-real/verification.md` (histórica) y `H02-H04/verification.md`, bajo el mismo directorio de sesiones.

- `chaski:identity:smoke`: OIDC, roles, catálogo, POST manual 403, logout y guest deshabilitado.
- `chaski:template:smoke`: generación, ownership ajeno rechazado, tareas privadas, repetición equivalente.
- `chaski:template:ui`: recorrido visual real y ausencia de enlace de creación para viewer.
- `chaski:techdocs:build`: documento generado/leído con OIDC.
- TypeScript, build app/backend, lint backend/plugins y pruebas de autorización/preflight verificadas; detalles en evidencia.
- `chaski:github:preflight`: IDENTITY_VERIFIED, código 0 con la credencial local actual; el preflight solo comprueba identidad/acceso.
- `chaski:github:publish-demo`: publicación pública real y replay de la misma operación/SHA.
- `chaski:github:publish-ui`: formulario real con OIDC, recuperación de la misma operación y URL/SHA visibles; código 0 después de reiniciar servicios.
- `chaski:github:verify-demo`: descarga y comprueba el SHA publicado; build, 6 pruebas y endpoints HTTP del código remoto verificados.
- `chaski:github:protect-demo`: regla de main leída por GET, VERIFIED; una aprobación, stale reviews descartadas, administradores sujetos y force-push/borrado denegados. qualityGate PENDING_H06.

## Próxima continuación

Leer H04, S009, D016, `chaski/docs/publicacion-github.md` y `bloqueante/02_PROTECCION_RAMA.md`. Credencial local operativa. Demo pública `mscgh-poc/chaski-demo-items-free`, operación `e6e9f3e2-35cd-4396-8606-d6701e3f039d`, SHA `f0b23029a22a69019b18e5442b14e79da01b8398`. Publicación con adapter API Git recuperable desde Scaffolder (D015). Revisión humana protegida, calidad aún no aprobada. La demo privada S008 y sus artefactos permanecen históricos.

No recrear H02/H03 ni eliminar sus artefactos. Los servicios generados y tareas de prueba permanecen en runtime/PostgreSQL; el contenedor de prueba del workload se detuvo conservando la imagen. El estado histórico «sin Git» de S001–S004 corresponde al momento de esas sesiones.
