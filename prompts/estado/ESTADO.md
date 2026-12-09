# Estado persistente de implementación

**Vigente el 7 de diciembre de 2026 (S039).** Rama `feat/h09-dast-promocion-real` sobre `eef80e7`. **Todos los hitos H00–H14 están `HECHO`** (`H06.5` queda `OMITIDO_POR_PERFIL` por D017/D021). Se cerró en vivo el recorrido completo `merge PR #2 (cf68a2e0) → pipeline.merge PASS → chaski-dev HEALTHY → OWASP ZAP Baseline+API Scan PASS (y negativo FAIL) → chaski-qa HEALTHY → aprobación distinta approver → chaski-prod-local HEALTHY → métricas reales H13 OK` sobre `kind-chaski-lab` con `pwsh 7.7.0`.

**Próxima continuación.** Fusionar el PR de `feat/h09-dast-promocion-real` a `main` y entregar el paquete ZIP reproducible (`chaski:evidence:package`).

## Extensión de interfaz posterior a H14 · 2026-12-09

En curso por solicitud del usuario: priorizar una vista de revisión de PR con título,
commits, archivos/diff, estado del runner y logs; la evidencia REAL_LOCAL y herramientas
existentes siguen disponibles. D022 define que Ollama local propone primero y requiere
confirmación humana antes de abrir un PR borrador, sin merge. El panel del catálogo,
simulaciones y operaciones pasa a una sección plegada.

**Estado (2026-12-09):** implementación disponible en `main`; las actualizaciones de
estado quedan locales. Pasan 9 pruebas backend de la vista, 9 de `assistance.test.ts`,
3 frontend dirigidas y builds de ambos plugins y de la app. La imagen Docker se
reconstruirá con el ajuste S041; Backstage está saludable con la versión anterior hasta
que termine esa operación. El flujo de Ollama con el contexto real de una PR y la
experiencia con sesión autenticada siguen sin validarse. El lint frontend pasa; el
backend conserva fallos preexistentes.

## Tablero de hitos

| Hito | Estado | Evidencia / siguiente paso |
| ---- | ------ | -------------------------- |
| H00 | HECHO | Diagnóstico inicial, sesión S001 |
| H01 | HECHO | Arranque y persistencia, S002–S003 |
| H02 | HECHO | Cuatro identidades OIDC, permisos y pruebas reales, S005 |
| H03 | HECHO | Generación real Scaffolder, build/test/Docker/Helm y UI, S005 |
| H04 | HECHO | Publicación pública, catálogo ligado al SHA, replay idempotente, PR/status reales y protección PENDING/VERIFIED en portal; S008–S012 y S010b |
| H05 | HECHO | Outbox/jobs/leases/DLQ, poller y vista; PR real abierto/actualizado/cerrado tras caída, concurrencia PostgreSQL (S012); smoke de main (S010b) |
| H06 | HECHO | H06.1–H06.4 verificados en vivo en S025–S026 y revalidados en S038 sobre `chaski-demo-cierre-ms` (`TESTS_FAILED` `ac2abb51` → status `failure`, `PASSED` `30643b0d` → status `success`, 14 reportes nativos); H06.5 `OMITIDO_POR_PERFIL` por D017/D021 |
| H07 | HECHO | ZIPs `REAL_LOCAL` determinísticos con reportes nativos, verificación externa antes/después de reiniciar PostgreSQL y Backstage (`verify-runner-run.mjs`), hold idempotente, auditoría encadenada y bloqueo `viewer` 404 (T11–T12, S038) |
| H08 | HECHO | H08.1–H08.3 cerrados en vivo en S039: merge PR #2 de `chaski-demo-items-v2` (`cf68a2e0`), job `pipeline.merge` `753ea22c` PASS (14 reportes nativos, digest `sha256:94ee5c45…`), GitOps commit `67a9c652` y `chaski-dev` `HEALTHY` en `kind-chaski-lab` |
| H09 | HECHO | H09.1 OWASP ZAP 2.16.1 real fijado por digest (`zap-dast.ps1`): Baseline+API Scan `PASS` (`94b42b5a…`) y negativo `FAIL` (`85697efb…`); H09.2 promociones reales por digest en `kind` (`qa` `446de220`, aprobación distinta `approver`, `prod-local` `82db71c7`, `HEALTHY`, invalidación por `configDigest` y `403`/`409` verificados); H09.3 recuperación 14,5 s e incidentes en portal (S030/S034/S039) |
| H10 | HECHO | Propuesta real Ollama (`llama3.2:latest`, `REAL_LOCAL`), etiqueta `fixture` (`SIMULATED`), guardrails `400 REJECTED_BY_GUARDRAILS`, aplicación en rama `chaski/fix/cf713799` + PR borrador #2 sin automerge, reanálisis por runner local y escalado `409 FIX_ESCALATED` (T19–T21, S038) |
| H11 | HECHO | Campaña secuencial (`concurrency=1`) sobre 2 repos (`chaski-demo-cierre-ms` y `chaski-demo-items-free`) + replay idempotente + caso parcial T22; rotación local `chaski/runtime/secrets/` v1→v3 con nueva aceptada/anterior rechazada sin exponer valores (T23); Conftest/OPA 13/13 (T24, S038) |
| H12 | HECHO | Tres templates Scaffolder publicados en GitHub y registrados en catálogo (`API` OpenAPI en `chaski-demo-cierre-api` y `function` en `chaski-demo-cierre-fn` tras corregir `publish.ts`), `NOT_APPLICABLE` con razón en `gate.ts`, Azurite Queue (`function-smoke.ps1`), Spectral/oasdiff 6/6 (`apiops-smoke.ps1`) y Nginx Gateway con tráfico HTTP `/v1/`, `/v2/` y rollback (`gateway-smoke.ps1`, T25, S038) |
| H13 | HECHO | Motor trazable (`metrics.ts`) conectado a despliegues reales (`dev_deployment` y `real_promotion`), API `GET /metrics` y `GET /metrics/export` (CSV/JSON), aislamiento `REAL_LOCAL`/`SIMULATED`, cohorte real `prod-local` viva en S039 (`deploymentFrequency: 0.1429`, `leadTime: 0.34 min`, `changeFailureRate: 0%`) y T26 |
| H14 | HECHO | Orquestador honesto `chaski:verify --require-kind` con `kind-cluster` en `PASS`, T27 en clon limpio aislado, benchmark AS-IS vs TO-BE (3 repeticiones), guía final + matriz RF/RNF (`chaski/docs/entrega-final.md`) y paquete ZIP reproducible sin secretos (`chaski:evidence:package`, S038–S039) |

## Historial de sesiones anteriores a S025

**Alcance ampliado H07–H11 (2026-12-02):** H07 añade recibo verificable y corrige
listado REAL_LOCAL. H08/H09 tienen API y pantalla de escenarios SIMULATED persistentes
con promociones/aprobación/escalado; Kubernetes y ZAP reales siguen pendientes.
H10 añade propuestas fixture/Ollama local opcional y límites de diff; no aplica cambios.
H11 añade validación estática local y planes persistentes de campaña; ejecución/rotación
pendientes. No se declaran estos hitos reales HECHO. Informe consolidado:
[bloqueos y pendientes H07–H11](../../bloqueante/RESUMEN_H07_H11.md).

Comprobado en Docker con PostgreSQL y OIDC operator/approver/viewer: migraciones,
pantallas, idempotencia, promoción demo, aprobación distinta, plan sobre dos repos
y denegaciones de permisos. TypeScript, 13 pruebas backend y 2 frontend pasan.
Docker se recuperó tras una interrupción temporal; no es un bloqueo vigente.

**Validación posterior 2026-12-02:** login OIDC real dentro de Docker y consultas de
operador OK. H07 SIMULATED: ZIP/UI/verificador/auditoría/permisos y persistencia de
hashes tras reinicio comprobados. Esta base tiene dos demos y solo un job de contrato;
no hay pipelines reales ni token/configuración del runner. H06.4 real sigue pendiente
de preparar ese runner local. Corregido gate para rechazar hallazgos ausentes y fases
Trivy duplicadas (12 pruebas gate/runner pasan). No se publicó un status de calidad.

**Actualización 2026-12-02 — Docker local:** frontend/backend ejecutados en el servicio
Backstage de `chaski-local` con Node 24.22.0 Linux, sin Node Windows. Se reutilizaron
PostgreSQL/Keycloak y sus volúmenes. Los tres servicios están saludables; 3000/7008
HTTP 200 y discovery OIDC interno 200, también tras reiniciar Backstage. H06/H07:
15 pruebas dirigidas pasan dentro de Docker; login completo y status GitHub real
siguen pendientes. Arranque: [docker-local.md](../../chaski/docs/docker-local.md).
El bloqueo histórico de Docker apagado queda resuelto.

**Fecha:** 2026-12-01 (integración de líneas paralelas, D021).
**Política vigente:** AGENTS.md: Free Tier y herramientas locales, demos públicas, Markdown sincronizado; D017 permite simulaciones etiquetadas SIMULATED y D021 fija que la ejecución real local disponible es la fuente del gate. Repositorio principal sin cambio de visibilidad.
**Trabajo actual:** checkout actualizado a `e0697a9` (main limpio tras pull); rama de trabajo `chaski/h06-h07-real-evidence`. H06.1–H06.3 reales y laboratorio SIMULATED conviven; H06.4 y H07 real en implementación.
**Estado:** H00–H05 HECHO; H06 EN_CURSO (H06.1–H06.3 HECHO; laboratorio SIMULATED como complemento); H07 PARCIAL.
**Avance actual:** H06.4 implementa evaluación con `gate.ts`, publicación explícita de status y recuperación autenticada; TypeScript compila y lint no reporta errores. Falta aplicar migración, probar resultados reales PASS/FAIL en GitHub y comprobar el status asociado al SHA correcto. H07 ahora sella ZIP reproducible de jobs reales, registra auditoría encadenada y permite exportación/verificación con control de acceso; falta correr la migración y los smokes de persistencia, verificador externo y retención sobre runs reales.
**Checkout:** Backstage 1.57.0; base `e0697a9`; rama `chaski/h06-h07-real-evidence`.
**Gestor:** Yarn 4.13.0 fijado; Node portátil 24.22.0 en `%LOCALAPPDATA%/Chaski/toolchain/node-v24.22.0/node-v24.22.0-win-x64`. El Node global 22.17 no satisface engines.
**Perfil:** local, PostgreSQL 5433, Keycloak 8080, backend 7008, frontend 3000; secretos solo en `.env` ignorado.

## Subtareas terminadas y límites

| Subtarea | Estado | Resultado                                                                                                                                                                                                               |
| -------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| H02.1    | HECHO  | Catálogo local con relaciones y TechDocs, S004; TechDocs revalidado con OIDC en S005                                                                                                                                    |
| H02.2.a  | HECHO  | Realm exportable sin contraseñas, cuatro cuentas, provisionamiento repetible y callbacks locales configurables                                                                                                          |
| H02.2.b  | HECHO  | Login/logout real con Chromium para cuatro sujetos distintos; sin guest, sin fallback fuera del catálogo                                                                                                                |
| H02.3    | HECHO  | Política por nombre de permiso, roles, acciones Scaffolder limitadas, ownership de tareas/servicios y logs de decisiones; API 401/403 y UI comprobadas                                                                  |
| H03.1    | HECHO  | Fastify/TypeScript, endpoints HTTP, OpenAPI, tests/cobertura, Dockerfile no root y lockfile                                                                                                                             |
| H03.2    | HECHO  | Template registrado; validación backend de slug, owner, sistema, runtime/visibilidad; generación real por developer/operator; formulario UI completo                                                                    |
| H03.3    | HECHO  | Servicio generado instala con lockfile inmutable, compila y pasa 6 pruebas; 100% cobertura de lógica HTTP; Docker HTTP 200/UID1000/read-only; Helm lint/template; repetición equivalente                                |
| H04.1    | HECHO  | IDENTITY_VERIFIED real; creación pública/privada, Contents, Administration, PR borrador #1 y commit status `chaski/capability-probe` VERIFIED en GitHub real (S012); permisos mínimos documentados                      |
| H04.2    | HECHO  | Reserva/publicación durable conectada a Scaffolder, Catalog y replay reales; recuperación de fallos y conflictos con fixtures                                                                                           |
| H04.3    | HECHO  | Portal real (S012): PENDING sin regla y VERIFIED tras `protect-demo`, UI y API coinciden; viewer sin tarjeta y API 404. Código publicado compila y pasa 6/6 sin token. `chaski/quality-gate` requerido queda para H06.4 |

| H05.1 | HECHO | Migraciones, outbox transaccional, leases con heartbeat, resultado tardío rechazado, DLQ y reintento autorizado; job viejo SUPERSEDED (T06); concurrencia y duplicados en PostgreSQL real (T05) |
| H05.2 | HECHO | Poller real: baseline, `pr.opened`, `pr.synchronized` con un job por SHA, `pr.closed` reconciliado tras reinicio sin duplicados; ETag/paginación/403/429/red con fixtures; merge solo fixtures (no se fusiona demo) |
| H05.3 | HECHO | Vista de eventos/jobs con correlationId verificada en portal (developer/viewer); webhook HMAC con router real y SQL; sin webhook remoto ni túnel |

| H06.1 | HECHO | Runner `packages/chaski-runner` con token propio; claim/heartbeat/result con fencing; fork REJECTED; nuevo SHA supersede/cancela. Real: PR reabierto → contenedor sin red/no root/solo lectura/sin socket ni secretos, ISOLATION_VERIFIED; SHA intermedio SUPERSEDED sin ejecutarse. Cancelación de un job en ejecución probada en pruebas y kill por timeout con Docker real |

| H06.2 | HECHO | Política versionada `chaski/policies/quality-gate.v1.json` (digest en cada resultado); install con red y sin scripts, lint/build/test sin red; JUnit y cobertura con digest; clasificación PASSED/LINT/BUILD/TESTS/NO_TESTS/COVERAGE/TECHNICAL/TIMEOUT; imagen del SHA con label de revisión. Real en PR: PASSED 6/6 100 % e imagen `sha256:eaa422e7…`; variante con prueba fallida → TESTS_FAILED sin imagen. Fixtures Docker reales: cada negativo falla por su razón |

| H06.3 | HECHO | Semgrep (reglas propias v1), Trivy fs/imagen (SCA, IaC, imagen; DB vigente), Gitleaks (historia completa) por digest, sin red; JSON/SARIF/CycloneDX con digest; severidad normalizada; ausencia/parseo inválido = ERROR. Fixtures Docker: cada control dispara, skeleton limpio sin HIGH. Real en PR: fuente sin HIGH; imagen v1 con 9 HIGH corregibles de la base (D019). Template `microservice-v2` (D020): demo `chaski-demo-items-v2` PASSED con imagen 0 HIGH/CRITICAL |
| H06-demo | HECHO (complemento D017) | Laboratorio SIMULATED: escenarios success/failure/error persistidos, idempotencia, 409 y descarga de manifiesto en portal; nunca publica status ni autoriza despliegues (S011b) |

La cobertura del workload mide `src/app.ts`; el launcher se comprueba arrancando Docker. Los items son datos demo en memoria. Los permisos de Fix/promoción/rollback solo son contratos; sus endpoints todavía no existen. Los logs de permisos no sustituyen la auditoría durable de H07.

## Verificación y reproducción

Guías vigentes: `chaski/docs/identidad-y-plantillas.md`, `chaski/docs/arranque-local.md` y `chaski/docs/publicacion-github.md`.
Evidencia local: `chaski/evidence/dev-sessions/H04-s010/` (S012, otro equipo), `H04-free/verification.md`, `H04-real/verification.md` (histórica) y `H02-H04/verification.md`, bajo el mismo directorio de sesiones.

- `chaski:identity:smoke`: OIDC, roles, catálogo, POST manual 403, logout y guest deshabilitado.
- `chaski:template:smoke`: generación, ownership ajeno rechazado, tareas privadas, repetición equivalente.
- `chaski:template:ui`: recorrido visual real y ausencia de enlace de creación para viewer.
- `chaski:techdocs:build`: documento generado/leído con OIDC.
- TypeScript, build app/backend, lint backend/plugins y pruebas de autorización/preflight verificadas; detalles en evidencia.
- `chaski:github:preflight`: IDENTITY_VERIFIED, código 0 con la credencial local actual; el preflight solo comprueba identidad/acceso.
- `chaski:github:publish-demo`: publicación pública real y replay de la misma operación/SHA.
- `chaski:github:publish-ui`: formulario real con OIDC, recuperación de la misma operación y URL/SHA visibles; código 0 después de reiniciar servicios.
- `chaski:github:verify-demo`: descarga y comprueba el SHA publicado; build, 6 pruebas y endpoints HTTP del código remoto verificados.
- `chaski:github:capabilities-demo`: PR borrador #1 y commit status de permisos VERIFIED en GitHub real (S012); qualityGate PENDING_H06.
- `chaski:github:repositories-ui`: consulta de protección por operación en el portal con OIDC real (developer PENDING/VERIFIED, viewer 404); S012.
- `chaski:runner` (`--setup`, `--once`): runner local H06.1; guía `chaski/docs/runner.md`.
- `chaski:engine:pr-demo` y `chaski:engine:ui`: ciclo real de PR observado por el motor y vista del portal; S012.
- Línea de main: `simulation-smoke`, `evidence-smoke`, `engine-smoke` y `verify-evidence` (S010b/S011b); guías `chaski/docs/calidad.md` y `chaski/docs/evidencias.md`.
- `chaski:github:protect-demo`: regla de main leída por GET, VERIFIED; una aprobación, stale reviews descartadas, administradores sujetos y force-push/borrado denegados. qualityGate PENDING_H06.

## Continuación histórica de S009

En S009 la indicación era leer H04, S009, D016, `chaski/docs/publicacion-github.md` y `bloqueante/02_PROTECCION_RAMA.md`. Credencial local operativa. Demo pública `mscgh-poc/chaski-demo-items-free`, operación `e6e9f3e2-35cd-4396-8606-d6701e3f039d`, SHA `f0b23029a22a69019b18e5442b14e79da01b8398`. Publicación con adapter API Git recuperable desde Scaffolder (D015). Revisión humana protegida, calidad aún no aprobada. La demo privada S008 y sus artefactos permanecen históricos.

No recrear H02/H03 ni eliminar sus artefactos. Los servicios generados y tareas de prueba permanecen en runtime/PostgreSQL; el contenedor de prueba del workload se detuvo conservando la imagen. El estado histórico «sin Git» de S001–S004 corresponde al momento de esas sesiones.
