# Estado persistente de implementación

**Estado:** H01 HECHO; H02 en curso.  
**Siguiente subtarea:** H02.2, según `prompts/hitos/H02_CATALOGO_Y_ROLES.md`.  
**Fecha de última actualización:** 2026-11-30.  
**Checkout:** primera versión local de Backstage 1.57.0 en `C:\Users\USUARIO\Desktop\LAMAR\chaski`; el usuario confirma que aún no está subida a GitHub. No hay `.git` local; commit/rama/remotes: no aplican todavía.  
**Gestor:** Yarn 4.13.0 fijado en `.yarn/releases`; lockfile v8.  
**Perfil:** base local Chaski preparada en H01.1; H01 en curso.

## Tablero de hitos

| Hito | Estado | Evidencia | Próxima subtarea |
|---|---|---|---|
| H00 | HECHO | `chaski/docs/diagnostico-inicial.md`; alcance inicial confirmado por el usuario | — |
| H01 | HECHO | H01.1–H01.3 cerradas; sesiones S002–S003 y evidencia local | — |
| H02 | EN_CURSO | H02.1: catálogo local y TechDocs verificados; H02.2 en curso | H02.2 |
| H03 | PENDIENTE | — | H03.1 |
| H04 | PENDIENTE | — | H04.1 |
| H05 | PENDIENTE | — | H05.1 |
| H06 | PENDIENTE | — | H06.1 |
| H07 | PENDIENTE | — | H07.1 |
| H08 | PENDIENTE | — | H08.1 |
| H09 | PENDIENTE | — | H09.1 |
| H10 | PENDIENTE | — | H10.1 |
| H11 | PENDIENTE | — | H11.1 |
| H12 | PENDIENTE | — | H12.1 |
| H13 | PENDIENTE | — | H13.1 |
| H14 | PENDIENTE | — | H14.1 |

## Registro de subtareas de H00

| Subtarea | Estado | Resultado/verificación |
|---|---|---|
| H00.1 | HECHO | Checkout local inicial inspeccionado. No está bajo Git todavía, confirmado por el usuario; SHA/branch/remotes no aplican a esta primera versión. |
| H00.2 | HECHO | Windows x64, RAM/disco, versiones, herramientas y listeners documentados en diagnóstico. |
| H00.3 | HECHO | Mapa frontend/backend, perfil de integración, comando de inicio previsto y diseño de `chaski:doctor` registrados. El arranque real se verificará tras prerrequisitos en H01. |

## Registro de subtareas de H01

| Subtarea | Estado | Resultado/verificación |
|---|---|---|
| H01.1 | HECHO | Compose PostgreSQL, overlays, doctor e inicio por workspace implementados. `chaski:infra:up` ejecutado y healthcheck pasó; evidencias en `chaski/evidence/dev-sessions/H01.1/verification.md`. |
| H01.2 | HECHO | Plugins Backstage integrados, portada Chaski, APIs con consulta DB, schema backend-only y migración versionada; pruebas/build/config check en S003. |
| H01.3 | HECHO | Semilla `profile` idempotente; backend y PostgreSQL reiniciados conservando una fila; `chaski:smoke` valida APIs, frontend sin secretos y guest DENY; S003. |

## Registro de subtareas de H02

| Subtarea | Estado | Resultado/verificación |
|---|---|---|
| H02.1 | HECHO | System, grupos, usuarios, API, Resource y Component locales con relaciones reales; TechDocs se construye y publica localmente; smoke de catálogo/relaciones y permisos pasó. Evidencia H02.1. |
| H02.2 | EN_CURSO | Implementando Keycloak local, OIDC y resolución estricta de las identidades del catálogo. |
| H02.3 | PENDIENTE | Política RBAC efectiva, auditoría y bloqueo de mutaciones por rol. |

## Capacidades reales verificadas

| Capacidad | Estado |
|---|---|
| Portal y PostgreSQL | HECHO para el perfil H01 local: Backstage app/backend reales y PostgreSQL persistente; smoke y reinicios verificados |
| Identidad y roles | PARCIAL: H02.1 catálogo de roles listo; guest local todavía activo hasta integrar OIDC en H02.2; RBAC efectiva pendiente H02.3 |
| GitHub y protección de rama | PENDIENTE H04; aún no hay repositorio remoto ni configuración GitHub |
| Runner y escáneres | NO_EJECUTADO |
| kind / DAST / rollback | PARCIAL: kubectl presente; kind y Helm no encontrados; DAST/rollback no ejecutados |
| Modelo local Chaski Fix | NO_EJECUTADO; listener 11434 detectado, modelo/API no validados |
| Functions/Azurite/APIOps | NO_EJECUTADO |
| Métricas con eventos reales | NO_EJECUTADO |

## Cierre de sesiones

- H00: HECHO como diagnóstico de la primera versión local; no se implementó lógica de producto.
- Comandos de diagnóstico y resultados: `chaski/docs/diagnostico-inicial.md`.
- No ejecutado: instalación, build, test e inicio; Node 22.17 no cumple `engines` y no hay dependencias instaladas. Se abordará como prerrequisito de H01.
- Decisión: D010 define el perfil explícito de configuración Chaski.
- Bloqueos: B001 cerrado (Git aún no aplica); B002 y B003 son requisitos/condiciones para el arranque, documentados.

- H01.1 HECHO: Compose PostgreSQL iniciado y saludable; perfiles de configuración, doctor, scripts y documentación implementados.
- Verificación reproducible: consultar `chaski/evidence/dev-sessions/H01.1/verification.md`.
- No ejecutado: Backstage CLI/config:check/app/backend por Node no compatible y dependencias ausentes.
- Servicio activo: Compose `chaski-local`, PostgreSQL `127.0.0.1:5433`, volumen persistente `chaski-local_postgres-data`.
- `.env` local tiene una contraseña aleatoria y está ignorado; no incluir su valor en logs/contexto.
- B003 cerrado para H01.1; B002 se cerró en S003 al preparar Node compatible e instalar dependencias.
- H01.2 HECHO: plugins frontend/backend, marca y ruta Chaski, salud/capacidades DB, schema backend-only, migración; configuración estricta pasa.
- H01.3 HECHO: semilla persistente única verificada tras reiniciar backend y PostgreSQL; smoke devuelve cuatro comprobaciones OK; guest create recibe DENY.
- Arranque documentado por `yarn run chaski:dev`; parada comprobada sin procesos ni listeners huérfanos en 3000/7008.
- Verificaciones S003 en `chaski/evidence/dev-sessions/H01.2-H01.3/verification.md`.

## Próxima sesión

H02.1 está HECHO. Continuar H02.2 usando `prompts/hitos/H02_CATALOGO_Y_ROLES.md` y sus referencias OIDC en `prompts/03_ENTORNO_LOCAL.md` y `prompts/05_SEGURIDAD_Y_GATES.md`. Checkout primera versión local sin Git. PostgreSQL permanece en Docker, puerto 5433; `.env` local está ignorado. No imprimir secretos.
