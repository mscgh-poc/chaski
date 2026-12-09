# Historial de sesiones de implementación

### S040 · 2026-12-09 · Auditoría UI/UX en vivo y rediseño con `impeccable`

- **Auditoría inicial en navegador (`http://localhost:3000`, `1280×800` y `390×844`, modo claro y oscuro):**
  - Puntaje inicial: Heurísticas de Nielsen `13/40`, Auditoría Técnica `7/20`.
  - Hallazgos críticos: 6 paneles operativos con controles HTML nativos sin estilizar (blancos/grises en modo oscuro), hero de marketing genérico + SVG decorativo sobre una consola operativa, 30 tarjetas repetitivas sin filtros en `EnginePanel`, desborde de `"0.1429 despliegues/día"` en `MetricsPanel`, boilerplate intacto (`My Company Catalog`, `Welcome to Backstage! 👋`), entrada duplicada `Home` (`/home`) en sidebar y botones táctiles de `23.6px` en móvil.
- **Implementación (`feat/ui-ux-impeccable-audit`):**
  - Creados `PRODUCT.md` y `DESIGN.md` con contexto de producto (`register: product`) y tokens OKLCH para **Chaski · Día** y **Chaski · Noche**.
  - Limpieza de shell y boilerplate: `app-config.yaml` (`organization.name: Chaski`), `packages/app/public/index.html` (`lang="es"`), `Sidebar.tsx` / `SidebarLogo.tsx` (entrada única `Inicio`), `homeModule.tsx` (guía en español) y `keycloakModule.tsx` (Sign-In en español con CTA primario de alto contraste).
  - Sistema unificado en `packages/app/src/chaski.css` y `brandModule.tsx`: primitivas de botones, inputs, selects, textareas, checkboxes, badges semánticos, tablas compactas, objetivos táctiles `>= 44px` en móvil y cero controles nativos sin estilo.
  - Refactorización de `ChaskiHomePage.tsx` y los 7 paneles (`RepositoriesPanel`, `EnginePanel`, `RunnerEvidencePanel`, `MetricsPanel`, `AssistancePanel`, `SimulationPanel`, `DeliveryDemoPanel`) con tono de herramienta terminada, tabla filtrable de trabajos, formularios empáticos con pistas contextuales, aislamiento visual del bloque `SIMULATED` y 100 % de compatibilidad con los selectores de pruebas existentes.
- **Verificación:**
  - `plugins/chaski` unit tests: **2/2 suites, 3/3 tests PASS** (`ChaskiHomePage.test.tsx`, `plugin.test.ts`).
  - `plugins/chaski-backend` `assistance.test.ts`: **6/6 tests PASS**.
  - `yarn tsc`: **0 errores**.
  - Re-auditoría en vivo en navegador: Heurísticas de Nielsen **`33/40`**, Auditoría Técnica **`17/20`**, `Chaski Catalog` verificado, cero desbordes en `MetricsPanel` y cero controles nativos sin estilo en modo claro y oscuro.
- **Iteración v2 (100 % inglés, herramienta final, Sign-Out y Gemini AI Studio):**
  - Pantalla de Sign-In minimalista (`Sign in to Chaski`) con flujo de redirección en misma pestaña (`enableExperimentalRedirectFlow: true`) y botón directo **Sign Out** en el menú lateral (`Sidebar.tsx`).
  - Inicio convertido en espacio de trabajo con **5 pestañas exclusivas** (`Repositories`, `Activity & Deployments`, `Quality Evidence`, `Delivery Metrics`, `Remediation & Ops`), eliminando de la UI los paneles `SIMULATED` y traduciendo portal, `catalog-info.yaml` y las 3 plantillas Scaffolder a inglés.
  - `Remediation & Ops` dividido en 4 flujos guiados paso a paso (`AI Code Fix`, `Kubernetes Policy Check`, `Fleet Image Campaign`, `Credential Rotation`).
  - Eliminado el enlace `404` `Register Existing Component` del sidebar, precargado `Catalog Graph` con `system:default/chaski-demo` y mejorado el espaciado en `/catalog` y `/create`.
  - Añadido proveedor **Gemini AI Studio** (`provider: 'gemini'`) en `plugins/chaski-backend/src/assistance.ts` leyendo `GEMINI_API_KEY` y `GEMINI_MODEL` únicamente desde `.env` local, manteniendo todos los guardrails de `validateFixDiff` y PR borrador sin automerge.

### S039 · 2026-12-07 · Cierre integral H08, H09, H13 y H14 con `kind` y OWASP ZAP reales

- **Implementación H09.1, H09.2 y enlace H13:**
  - Migración `20261214000000_dast_and_promotions.js`: tablas `dast_run` y `real_promotion` (compatibles con PostgreSQL y SQLite).
  - `plugins/chaski-backend/src/qaPromotion.ts` y `router.ts`: registro auditado de corridas OWASP ZAP reales (`POST/GET /dast/runs`), preflight QA validado contra `dast_run` PASS + `policyDigest` + `configDigest` (invalidación al cambiar `configDigest`), y flujo de promociones reales `dev → qa → prod-local` (`POST/GET /promotions`, `POST /promotions/:id/approve` con identidad `approver` distinta, expiración y vinculación exacta al sujeto, `POST /promotions/:id/complete`).
  - `plugins/chaski-backend/src/metrics.ts`: lectura de despliegues reales `REAL_LOCAL` desde `dev_deployment` y `real_promotion` manteniendo aislamiento estricto frente a `SIMULATED`.
  - Scripts operativos: `chaski/scripts/zap-dast.ps1` (OWASP ZAP `2.16.1` fijado por digest `sha256:7840969c…` en red Docker `--internal`, Baseline + API Scan + `-NegativeFixture`), `chaski/scripts/kind-promote.ps1` (promoción real por digest sin reconstruir hacia `chaski-qa` y `chaski-prod-local` en `kind`) y `chaski/scripts/h09-promote-e2e.mjs`.
  - Pruebas unitarias en Docker: `qaPromotion.test.ts`, `devDeployment.test.ts` y `metrics.test.ts` (**3/3 suites, 12/12 pruebas PASS**).
- **Verificación E2E en vivo (`kind-chaski-lab` + `pwsh 7.7.0`):**
  - **H08.3:** tras fusionar el PR #2 de `mscgh-poc/chaski-demo-items-v2` (`cf68a2e000144abb9d4d2bd2dfa29bc1a9123f70`), el runner local completó `pipeline.merge` (`753ea22c-c412-4864-922e-dc3e99e7128b`, 6/6 tests, 100 % cobertura, 0 HIGH/CRITICAL, 14 artefactos nativos, digest `sha256:94ee5c45…`) y `dev-deployment.mjs` desplegó `chaski-dev` en `HEALTHY` (commit GitOps `67a9c652…`).
  - **H09.1:** `zap-dast.ps1` sobre el digest fusionado `sha256:94ee5c45…` completó Baseline + API Scan en `PASS` (`high: 0, medium: 0, low: 0, info: 1`, SHA-256 `94b42b5a…`) y el caso negativo (`-NegativeFixture`) en `FAIL` (`medium: 2, low: 1`, SHA-256 `85697efb…`).
  - **H09.2:** `h09-promote-e2e.mjs` verificó bloqueo `viewer` (`403`/`404`), invalidación por cambio de `configDigest`, despliegue por digest en `chaski-qa` (`HEALTHY`, commit `446de220…`), bloqueo de autoaprobación (`403`) y `SUBJECT_MISMATCH` (`409`), aprobación por `approver` y despliegue por digest en `chaski-prod-local` (`HEALTHY`, commit `82db71c7…`). Evidencia en `chaski/evidence/dev-sessions/H09-H13-live/checks.json`.
  - **H13:** `GET /metrics` y `GET /metrics/export?format=csv` sobre `prod-local` (`REAL_LOCAL`) devolvieron `OK` (`deploymentFrequency: 0.1429`, `leadTime: 0.34 min`, `changeFailureRate: 0%`, `SIMULATED` aislado).
  - **H14:** revalidado `chaski:verify --require-kind` con `kind-cluster` en `PASS` y regenerado `chaski:evidence:package`.

### S038 · 2026-12-06 · Cierre de validaciones H06–H07, H10–H12 y entregables H14

- **Correcciones de código y scripts:**
  - `chaski/scripts/gateway-smoke.ps1`: corregido manejo de stderr/exit code de Docker en Windows PowerShell 5.1 sin `NativeCommandError`, validado rollback tras config inválida y añadido tráfico HTTP real paralelo (`/gateway/health`, `/v1/items` con `nosniff` hacia APIOps, `/v2/status`) más recarga inválida bloqueada.
  - `chaski/scripts/iac-policy-smoke.ps1`: asegurado exit code `0` tras el rechazo esperado de Conftest (`exit 1`).
  - `packages/backend/src/modules/chaski-generate.ts` + `plugins/chaski-backend/src/publish.ts`: añadida trazabilidad de `archetype` en `chaski-generation.json` e inclusión segura de `catalog-info.yaml` para publicar y catalogar también `chaski-apiops` (incluyendo entidad `API` OpenAPI) y `chaski-function`; cubierto en `publish.test.ts` (9/9).
  - `plugins/chaski-backend/src/assistance.ts`: corregido `applyFixProposal` para devolver `400 REJECTED_BY_GUARDRAILS` (en vez de `500`) cuando `validateFixDiff` rechaza rutas/límites; cubierto en `assistance.test.ts`.
  - `plugins/chaski-backend/src/router.ts`: corregida ruta de rotación de secretos a `chaski/runtime/secrets` (fuera de `chaski/evidence/`).
  - `plugins/chaski/src/components/AssistancePanel.tsx`: expuestos botones reales para `POST /fix/apply`, `POST /operations/campaign-plans/:id/execute` y `POST /operations/secrets/rotate`.
- **H06–H07 reales:** habilitados runner local y Ollama (`llama3.2:latest`) en `.env` local. Publicado y protegido `mscgh-poc/chaski-demo-cierre-ms` (`e69480b0`, `microservice-v2`, `chaski/quality-gate` obligatorio). Ejecutado runner local sobre PR #1: SHA fallido `ac2abb51` (`TESTS_FAILED`, status GitHub `failure`, ZIP `2d176eff...`) y SHA sano `30643b0d` (`PASSED`, 14 reportes nativos, status `success`, ZIP `bb99879b...`). Verificado `verify-runner-run.mjs` antes/después de reiniciar PostgreSQL y Backstage, hold idempotente y bloqueo `viewer` 404.
- **H10–H13 en vivo:** Ollama `llama3.2:latest` (`200 REAL_LOCAL`), `fixture` (`SIMULATED`), guardrail `400 REJECTED_BY_GUARDRAILS`, `POST /fix/apply` PR #2 (`chaski/fix/cf713799`, sin automerge) con reanálisis del runner local (`0a823e04`) y escalado `409 FIX_ESCALATED`; campaña secuencial 2 repos (`chaski-demo-cierre-ms` PR #4 + `chaski-demo-items-free` PR #3) con replay idempotente y fallo parcial T22 (`chaski-demo-cierre-api`); rotación secreta local v1→v3 (nueva aceptada, anterior rechazada); publicación + registro en catálogo de `chaski-demo-cierre-api` (`API` OpenAPI 3.0.3) y `chaski-demo-cierre-fn` (`function`); métricas `REAL_LOCAL`/`SIMULATED` aisladas y exportación CSV/JSON consistente (`pipelineMedianSeconds: 62.7`, `NO_DATA` donde no hay deploys).
- **H08–H09 pendientes:** PR #2 de `mscgh-poc/chaski-demo-items-v2` sigue abierto esperando revisión humana; este host Windows ejecuta PowerShell `5.1` (sin `pwsh 7.3+`) y carece de clúster `kind`, por lo que `kind-cluster` queda `BLOCKED` y `H08`/`H09`/`H13` (cohorte `prod-local`) permanecen `PARCIAL`.
- **H14:** creados `chaski:verify` (`chaski/scripts/verify.mjs` + `verify.test.mjs`), `t27-clean-repro.mjs`, `benchmark-as-is-to-be.mjs` (3 repeticiones AS-IS vs TO-BE), `chaski:evidence:package` (`chaski/scripts/package-evidence.mjs`) y `chaski/docs/entrega-final.md`.

### S035 · 2026-12-04 · PR de demo listo para probar merge a dev

- PR #16 integrado en main (c3e461c). Se abrió el PR #2 de la demo v2 desde main, con tres archivos de la sonda ya verificados y sin su archivo de prueba del motor.
- GitHub publicó success para a3d4a405f88968d1a72587c49216ef6800bc1933. Job 24feff8c-3309-48f3-8d54-b7f05ae033d7 y 14 reportes nativos. ZIP verificado a4193fd7f3e1bca913e310c7baeff47245b80c094a2c932ccc9fc5ac42d95c3c.
- GitHub marca el PR listo para revisión independiente y REVIEW_REQUIRED. El trabajador autenticado devolvió NO_RELEASE antes de la fusión. Tras el merge quedan pendientes el gate del SHA de main y el despliegue hasta HEALTHY.

### S034 · 2026-12-04 · Incidentes reales de dev en el portal

- PR #15 integrado en main (704c95c). El motor incluye los incidentes reales de dev, vinculados al SHA y digest de una ejecución visible con evidencia PASS.
- Un error preexistente de tipos UUID y texto en PostgreSQL producía HTTP 500 al listar despliegues. La migración 20261213000000 preserva los IDs y permite comparar los repositorios. La regresión se comprobó en PostgreSQL.
- OIDC y portal locales verificados: el operador vio el incidente de a34322a con 14,463 s de recuperación y el viewer ajeno no lo vio. Pasaron 81 pruebas backend y dos del portal. Quedan pendientes un merge aprobado en la demo y la promoción real.

### S033 · 2026-12-04 · Verificación de requisitos de QA

- PR #14 integrado en main (4b1560c). La demo v2 sigue sin merges.
- Consulta autenticada de requisitos para promover un job. Cruzó el SHA y digest aprobados con el ZIP real y detectó la ausencia de merge, release registrado y verificación de ejecución apta para QA. Un viewer ajeno recibió HTTP 404.
- Los tests cubren acceso ajeno, falta de requisitos y el bloqueo por falta de evidencia de ejecución incluso con gate y dev válidos. La consulta no crea despliegues.

### S032 · 2026-12-04 · Validación de nosniff en la imagen real de dev

- PR #13 integrado en main (4ba1d72). La sonda de la demo v2 incorpora dos cambios funcionales de la plantilla, el encabezado y sus comprobaciones. El commit intermedio 79a1653 quedó SUPERSEDED tras conservar los finales CRLF de la demo.
- El SHA final d17381fedac99c2dee5025dcd6dce59aa73ff15d pasó el gate real y GitHub publicó success. Job b0c185ac-fb08-4ca4-bb1a-1ace6ba91d9f con 14 reportes nativos, ZIP verificado y hold aplicado al publicar el release local.
- GitOps 9ce20cb2ea509f8815cff8095816c708cfdfe19d quedó HEALTHY en kind. Digest edb5fbf4f106. Resultado CHECKS_CLEAR, HTTP 200 y nosniff en las tres rutas. Reporte SHA-256 A450BC7465CACE617C76D0402B64049DA7D7A63CFFEA7DA81747E9F80B8E7A88, guardado en chaski/evidence/dev-sessions/H09-http/.
- El alcance sigue siendo READ_ONLY_HTTP_BASELINE y promotionEligible es false. La prueba desplegó la imagen del PR en dev; falta el recorrido disparado por un merge real de la demo.

### S031 · 2026-12-04 · Revisión HTTP pasiva de dev

- H08.3 ya está en main en 6d35a4b. H09.3 llegó a la rama auxiliar por el PR #11; el PR #12 lleva el delta a main. La demo v2 sigue sin merges.
- En kind, el SHA 243b732 y el digest 8cf01fa71db0 devolvieron HTTP 200 en salud y en items. Las tres respuestas carecían de nosniff. El reporte original queda bajo chaski/evidence/dev-sessions/H09-http, con SHA-256 F86A29DD7B9DD48E23B4BDF166D488186BD9A6EAF0E940EC3DE2CE85C20305C7.
- Se agregó nosniff a la plantilla. Pasaron cuatro pruebas de la política de revisión, seis pruebas de la plantilla y TypeScript. El informe sigue sin habilitar promociones. Queda construir y verificar el SHA corregido de la demo antes de avanzar con QA.

### S030 · 2026-12-04 · Salud y recuperación real en dev

- H08.2 está en main con el PR #8. El PR #10 integra H08.3, fusionado en la rama de H08.2 después del PR #8. Sigue pendiente un merge de la demo.
- En kind se publicaron dos artefactos aprobados. La caída controlada de a34322a se indujo escalando la demo a cero réplicas. Tres sondas reales fallaron con 10 segundos entre comprobaciones y un solo incidente. El commit local 18ab0a1 restauró 243b732, digest 8cf01fa71db0, y HTTP respondió ready tras 14,463 s desde la detección.
- Seis casos de política verificados, incluidos warmup, reinicio de conteo, escalado sin versión previa y ausencia de segundo intento. El diario local y la guía están en el bloque H09.3.

### S029 · 2026-12-04 · H08.3 conexión entre merge y dev

- H08.2 entró en la rama del PR #6 después de su merge. PR #8 integra ese delta en main. El bloque H08.3 se apoya en esa rama.
- Trabajador local y API OIDC verifican HEAD de main, PR fusionado, job pipeline.merge y evidencia PASS de ese SHA. La base registra transiciones, lease, commit observado y release estable anterior. El portal presenta estado, SHA y enlace local.
- Verificaciones: 78 pruebas backend incluidas pruebas de concurrencia de PostgreSQL, 2 de frontend y TypeScript. El trabajador autenticado devolvió NO_RELEASE sobre la demo real. En Git local/kind se comprobó la restauración por commit con un cambio de metadatos.
- Pendiente: probar un merge real con aprobación de otra identidad y comprobar el recorrido completo hasta HEALTHY. El PR de sonda permanece disponible para esa comprobación.

### S028 · 2026-12-04 · H08.2 reconciliación desde Git

- Release local dev `eb23b71763b078650e06c89607a6e6aa63862c29` para SHA `a34322a`. El bare y la copia de trabajo quedan en runtime y se excluyen del Git principal. Publicación repetida conserva el commit y el gate FAIL se rechaza.
- Se verificó el recibo con OIDC y se protegió el ZIP real del release con un hold. El reconciliador usó un token temporal de su cuenta, corrigió dos réplicas a una y registró el commit observado. La siguiente comprobación no aplicó cambios.
- Base H08.1 en el PR #6. Sigue H08.3 para conectar el merge y el portal.

### S027 · 2026-12-04 · H08.1 Kubernetes local

- Base c16d20e (PR #5). Rama feat/kubernetes-local. kind 0.31.0 con Kubernetes 1.34.3, kubeconfig aislado y tres namespaces.
- Job e8b6b0ea-9124-41bc-83d1-2bae8440f563, SHA a34322acab25dd6d729dc143cdee072782629f7b. Índice OCI aprobado b07cec00a4be y configuración de pod 30e655c3ee4c verificados. Deployment disponible, Service responde ready por HTTP y repetición conserva los recursos.
- ZIP FAIL y contexto ajeno rechazados antes de mutar. La cuenta permite patch en dev, deniega patch en QA y deniega lectura directa de Secrets. Próximo H08.2.
- Reproducción en chaski/docs/kubernetes-local.md.

### S026 · 2026-12-04 · Estado pendiente, protección y hold real

- Base be104b4, con los PR #3 y #4 integrados. Rama feat/gate-pendiente-proteccion. Las reglas de ramas y coautoría están en AGENTS.md.
- En GitHub, main de chaski-demo-items-v2 exige `chaski/quality-gate` y una revisión humana. El PR de sonda estaba BLOCKED con el SHA fallido 1e9f9f9. El SHA a34322acab25dd6d729dc143cdee072782629f7b pasó de pending a success. GitHub conserva REVIEW_REQUIRED en el PR borrador.
- En OIDC, el operador protegió con hold el ZIP REAL_LOCAL del SHA aprobado 243b732. Dos solicitudes devolvieron protected y dejaron un solo registro de auditoría. Se usó un candidato de release, quedando pendiente la asociación con releases publicados.
- Runner y API de protección: 13 pruebas aprobadas en Node 24.

### S025 · 2026-12-04 · Gate real, persistencia y exportación

Base 5485976 en main tras pull --rebase. Docker Desktop Linux, PostgreSQL, Keycloak y Backstage activos; login OIDC operator, migraciones hasta 20261211000000_fix_and_ops y preflight GitHub IDENTITY_VERIFIED. Demo pública chaski-demo-items-v2, PR 1. El runner local procesó estos cuatro SHA:

| SHA | Estado de calidad | Evidencia |
| --- | --- | --- |
| f4550169083c4e2805d03a4e811875e06fc58f6a | ERROR | Faltaban tres reportes de Trivy de imagen por ruta incorrecta de docker save. |
| 4d6cb0e8942f3f60497e803a09a45ac80f4e6c53 | FAIL | Siete hallazgos HIGH reales en BusyBox y bibliotecas OpenSSL. |
| 243b732cd8d1b375f478414afce53bd071708bfc | PASS | Paquetes de runtime corregidos; los 14 reportes nativos llegaron al sellado. |
| 1e9f9f91d73460328a6845998e01e60cf2812181 | FAIL | Variante de prueba fallida; JUnit y controles de fuente, sin imagen. |

Backend Node 24: 18 suites y 71 pruebas aprobadas, incluidas las dos de concurrencia en PostgreSQL. TypeScript y seis pruebas de clasificación/normalización del runner pasaron. Cuatro ZIP REAL_LOCAL y recibos idénticos antes/después de reiniciar Backstage; verificador independiente rechazó la copia alterada. Auditoría de 11 registros verificada. El CSV y JSON coinciden en las cuatro métricas de entrega; mediana auxiliar de pipelines 48,79 s sobre 11 jobs de siete días, confirmada con PostgreSQL. Evidencia local en chaski/evidence/dev-sessions/H06-H07-S025/. H11/H12 verificados en PR #3.

Pendiente del hito completo: estado pending y enforcement de rama en la demo v2 (GET de protección devuelve 404 Branch not protected); retención sobre releases reales y aceptación integral posterior. Ollama inaccesible en 127.0.0.1:11434. Continuar con los criterios pendientes del tablero.

## Formato de entrada

### S024 · 2026-12-02 · Avance secuencial H06.4/H07, H10/H11, H12 y H13 (sin Docker Desktop)

- Rama `chaski/h06-h13-avance` creada desde `main` (`b3450b0`) sin modificar `main` (D021).
- **Bloque 1 (H06.4/H07):** transporte autenticado de reportes nativos del runner (`POST /runner/jobs/:id/artifacts`, whitelist de JUnit/Coverage/Semgrep/Trivy/Gitleaks/CycloneDX, verificación SHA-256 y fencing de lease), sellado de esos artefactos dentro del ZIP `REAL_LOCAL` y auditoría encadenada compartida (`appendAuditRecord`) en publicación de repositorio y quality-gate.
- **Bloque 2 (H10/H11):** migración `20261211000000_fix_and_ops.js`; `applyUnifiedDiffToFiles` y `applyFixProposal` (`POST /fix/apply`: PR borrador en `chaski/fix/<id>`, sin automerge, escalado tras intento previo); `executeMaintenancePlan` (`POST /operations/campaign-plans/:id/execute`, concurrency=1, PRs idempotentes); `rotateWorkloadSecret` (`POST /operations/secrets/rotate`, secreto fuera de Git, solo ID/versión/hash en DB y auditoría); políticas reales OPA/Conftest (`chaski/policies/iac/workload.rego` + fixtures + `chaski/scripts/iac-policy-smoke.ps1`). Se respeta bloqueo de Ollama ausente.
- **Bloque 3 (H12):** templates `chaski-apiops` (con entidad `API` OpenAPI) y `chaski-function` (HTTP + Azurite Storage Queue + `function-smoke.ps1`) registrados en `app-config.chaski.yaml` y soportados en `chaski:service:generate`; `gate.ts` admite `NOT_APPLICABLE` solo con razón explícita; generador controlado de Gateway Nginx (`chaski/infra/gateway/render-nginx.mjs` + `gateway-smoke.ps1` con `nginx -t` y rollback).
- **Bloque 4 (H13):** motor `metrics.ts` (`chaski-metrics-v1`), endpoints `GET /metrics` y `GET /metrics/export` (CSV/JSON), pruebas exactas del caso numérico de `H13_METRICAS.md` y panel `MetricsPanel.tsx` («Métricas de entrega del laboratorio», aislamiento `REAL_LOCAL` vs `SIMULATED`, «Sin datos» en vez de `0%`).
- **Verificación ejecutada:** `yarn tsc` código 0; pruebas backend puras (`gate`, `assistance`, `metrics`) 13/13; runner/function/gateway (`node --test`) 19/19; frontend `ChaskiHomePage` y lint comprobados.
- **No ejecutado (pendiente Docker Desktop):** pruebas SQLite con Node 24/Docker (`runner.test.ts`), migración en PostgreSQL, runner real H06.4/H07, `iac-policy-smoke.ps1`, `function-smoke.ps1` y `gateway-smoke.ps1`. Hitos se mantienen en `EN_CURSO`/`PARCIAL` hasta correr los smokes en vivo.

### S023 · 2026-12-02 · H12.2 base APIOps local

- Se continúa por petición explícita con una unidad independiente de H12 sin dar
  por cerrados H07–H11. Se preserva la rama y el árbol modificado; sin rebase/push/PR.
- Base ejecutable `chaski/templates/apiops/skeleton`: OpenAPI 3.0.3 con base y revisión,
  Spectral 6.15.0 y oasdiff 1.41.0 por digest, API HTTP Node 24 y política de versión.
- `Test-Contract.ps1` pasa. `apiops-smoke.ps1`: 6 comprobaciones Docker pasan,
  incluyendo eliminación de ruta rechazada, ejemplo inválido rechazado y 2 pruebas
  Node de HTTP real/política de versión. Evidencia local `H12.2/checks.json` y logs.
- Sin red durante controles, sin dependencias Node Windows ni puertos/volúmenes
  nuevos persistentes. Descarga inicial de herramientas desde registros públicos.
- H12 PARCIAL: todavía no hay Template/catálogo/pipeline APIOps, Functions/Azurite
  ni gateway Nginx. Actualizado `bloqueante/RESUMEN_H07_H11.md` como pidió el usuario.

### S022 · 2026-12-02 · Avance hasta H11 y límites explícitos

- H07: API de recibo con hashes externos, arreglo del listado para UI, rechazo de evidencia corrupta y ausencia de digest sin inventar uno.
- H08/H09 D017: entrega demo persistente, hold de evidencia, idempotencia/revisión, DAST sintético, promoción, aprobación distinta/expirable/por sujeto y fallo terminal con rollback/escalado. UI y auditoría; ninguna mutación Kubernetes ni scan ZAP.
- H10: interfaz de propuestas, provider fixture SIMULATED y Ollama local opcional, límites de contexto/respuesta, redacción y parser de diff acotado; sin aplicación/PR ni fallback cloud.
- H11: validación estática local de manifiestos y snapshot persistente/auditado de campañas; no se presentan como OPA, PR ejecutado ni rotación real.
- TypeScript pasa; 13 pruebas dirigidas backend y 2 frontend pasan con Node 24 portátil; lint frontend sin errores. Docker se recuperó: migraciones PostgreSQL y UI comprobadas con `delivery-smoke.mjs`, login real operator/approver/viewer, idempotencia y aprobación distinta, plan sobre dos repos y permisos negativos. Entrega/DAST siempre SIMULATED; no se ejecutó despliegue.
- Pendientes y requisitos reales en `bloqueante/RESUMEN_H07_H11.md`. Hitos reales permanecen parciales; las pruebas de fixture no los cierran.
- Cierre técnico: imagen Docker reconstruida y Backstage recreado; tres servicios saludables, frontend/backend HTTP 200 y 13/13 pruebas backend dentro de la imagen final. Volúmenes preservados; sin push/PR ni rebase del árbol modificado.

### S021 · 2026-12-02 · Login Docker y aceptación H07 SIMULATED

- Chromium instalado para validación dentro del contenedor; helper OIDC admite entorno inyectado sin exigir archivo `.env` en la imagen. Nuevo smoke de consulta sin imprimir tokens ni resultados crudos.
- Login operador real, repositorios/motor/evidencias autorizados OK. Base de este equipo: dos demos, un contrato SUCCEEDED, cero pipelines reales; runner deshabilitado y sin token.
- `evidence-smoke` pasa: tres ZIP SIMULATED, verificador externo, bytes alterados rechazados, descarga UI, auditoría, aislamiento viewer y hashes conservados frente a la ejecución anterior.
- Gate endurecido: findings ausentes y dos Trivy de la misma fase producen ERROR. Pruebas dirigidas dentro de Docker: 12/12.
- Pendiente H06.4: configurar el runner y su ejecución local compatible con Docker; después realizar pipelines PASS/FAIL y comprobar statuses. No se atribuyen scans a los escenarios SIMULATED.

### S020 · 2026-12-02 · Pila íntegra en Docker Desktop

- Compose raíz incluye el Compose local con proyecto único `chaski-local`; reutiliza PostgreSQL/Keycloak existentes. Backstage ejecuta frontend/backend con Node 24.22.0 y dependencias Linux instaladas con lockfile inmutable.
- `.env`, dependencias Windows, runtime y evidencia fuera del contexto de build; secretos inyectados al iniciar. Bridge TCP interno conserva el issuer Keycloak localhost sin modificar el realm.
- Verificado: imagen construida, tres servicios saludables, HTTP 200 frontend/backend y discovery OIDC; reinicio Backstage conserva conexión PostgreSQL. Pila antigua en 7007 detenida, volúmenes y contenedores preservados.
- H06/H07: 3 suites/15 pruebas dirigidas pasan dentro del contenedor. No se equiparan con scans ni statuses GitHub reales. Login completo y publicación de status siguen pendientes.
- Guía PowerShell: `chaski/docs/docker-local.md`. No se requiere cambiar Node de Windows.

### S018 · 2026-12-01 · Hallazgos SonarCloud del PR #1

- El PR #1 falló el check externo **SonarCloud Code Analysis** (proyecto `mscgh-poc_chaski2`, app instalada en la organización; no es un workflow del repo): «Security Rating on New Code» C. Cinco hallazgos de flujo de datos: S7044/S8476 en `packages/chaski-runner/src/main.mjs` y `chaski/scripts/engine-pr-demo.mjs` (URL con datos externos) y S6350 en `packages/chaski-runner/src/process.mjs` (argumentos de comandos).
- Corrección en el punto de uso: URL del backend con host loopback fijo, puerto numérico, lista cerrada de rutas y `encodeURIComponent` del id (`runnerUrl`); nombre de repo codificado y rutas de API validadas en el script; `runCommand` limitado a `docker`/`git` y argumentos sin NUL; `git clone ... -- <url>` para impedir inyección de opciones.
- Verificación: runner 14/14 (incluye sonda y timeout con Docker real y pruebas nuevas de rutas); runner arrancado contra el backend sin errores de comunicación.
- Pendiente de decisión del equipo: README/D017 dicen «sin SonarCloud/Sonar», pero la app SonarCloud está conectada al repo principal como control del propio código de Chaski.
- Segundo análisis: 4/5 resueltos; quedaba S6350 con origen en la respuesta del backend (`job.id` → nombre de contenedor → `docker kill`). Nuevo `jobTag` (hex en whitelist + intento solo dígitos) usado en todos los nombres de contenedores/volúmenes, y `docker kill --`. Unitarias del runner 13/13; pruebas Docker no ejecutadas (Docker Desktop apagado).
- Decisión del equipo (2026-12-01): el perfil se mantiene en simulación por ahora (D017); pasar a GitHub Actions se evaluará si hay tiempo.
- Tercer análisis: Sonar no acepta la whitelist como saneamiento (el valor sigue derivando del backend). `jobTag` pasa a ser un identificador aleatorio local por ejecución (`randomBytes`), de modo que ningún nombre de contenedor/volumen deriva de datos remotos; el id del job queda en logs.

### S017 · 2026-12-01 · Integración de líneas paralelas

- `origin/main` traía `dd2420e` (simulaciones D017, `gate.ts`, evidencias/exportación H07) creado desde `8f81d93` sin incluir la rama local (H04–H06.3 reales). Respaldo `backup/s010-pre-merge`; _merge_ sin reescribir historia. Conflictos en `engine.ts` (mismas correcciones de lint; se conserva la versión con cola del runner), `router.ts` (imports de ambos) y estado/decisiones/sesiones (D021).
- Sesiones locales renumeradas S012–S016 (antes S010–S014); las de main quedan S010b/S011b. Decisiones locales D018–D020. Migración del runner renombrada a `20261207000000_runner.js` (fila de `knex_migrations` local actualizada).
- `chaski:dev` deja de abrir el navegador en cada arranque (`BROWSER=none`, opt-in `CHASKI_OPEN_BROWSER=1`): los reinicios habían acumulado pestañas.
- Al fusionar, Git aplicó la eliminación del `return` final de `ingestPullRequest` hecha en main; se restauró (tsc lo detectó). `simulation-smoke` y `engine-smoke` de main fijaban `chaski-demo-items-free` (solo registrado en la base de otro equipo): ahora aceptan `--name`. `engine-ui-smoke` ajustado porque contrato y pipeline comparten correlationId.
- Verificación tras el merge: tsc 0; plugin backend 56/56 con PostgreSQL (54 + 2 omitidas sin PG); plugin frontend 3/3; runner 12/12 unitarias; lint 0 errores. Backend reiniciado aplicó `20261205000000_simulations` y `20261206000000_evidence_exports`. Reales: `simulation-smoke --name=chaski-demo-items-v2`, `evidence-smoke`, `engine-smoke --name=chaski-demo-items-s010` y `engine-ui-smoke` código 0; claim del runner 204 con token y 401 sin él.

### S016 · 2026-11-30 · Template microservice-v2 (imagen endurecida)

- Usuario eligió endurecer ya. Dockerfile: `apk add --upgrade` con mínimos corregidos de musl/musl-utils/zlib y sin npm/corepack/yarn en runtime. Imagen local: 0 HIGH/CRITICAL, `/health/live` 200 con `--read-only`, UID 1000.
- Backend: `CURRENT_TEMPLATE_VERSION = microservice-v2`; replay usa la versión guardada; operación COMPLETED responde antes de comparar fuentes. Política con `microservice-v2`. Pruebas nuevas: reserva v1 histórica idempotente y replay completado con skeleton cambiado sin escrituras.
- Real: demo `chaski-demo-items-v2` publicada (`de7fca73`, templateVersion v2); replay de la operación v1 de s010 devuelve el mismo SHA. PR #1 v2 → runner PASSED 6/6 100 %, imagen `sha256:7f97af49…` con 0 HIGH/CRITICAL (6 MEDIUM, 4 LOW); los cuatro escáneres OK. Evidencia `H06-v2/runner-result.json`.
- Verificación: plugin backend 44/44 (+2 PG omitidas), lint 0 errores, tsc 0. Siguiente: H06.4.

### S015 · 2026-11-30 · H06.3 escáneres y normalización

- Imágenes fijadas: semgrep 1.131.0, trivy 0.65.0, gitleaks v8.28.0 (~360 MB); base Trivy en volumen `chaski-trivy-cache` (UpdatedAt 2026-11-30T18:59Z).
- `scanners.mjs`: fase fuente antes de install (Semgrep, Trivy fs, Gitleaks `--all --redact`) y fase imagen (Trivy sobre `docker save`); salida en volumen propio; JSON nativo + SARIF + CycloneDX con digest; normalización con mapeo de la política; job ERROR si falta/rompe un escáner.
- Ajustes encontrados al probar: `exec("...")` de Semgrep abarca template literals y `$RE.exec` excluía el `exec` importado (regla reescrita); Trivy requiere caché escribible (BoltDB); Semgrep antepone `rules.` al id.
- Fixtures Docker 3/3 (todos los controles disparan; secreto solo en historia detectado y no expuesto; skeleton sin HIGH; escáner ausente = ERROR) + 3 unitarias de normalización.
- Real en PR (SHA 7db2ccf0): PASSED, fuente 0 HIGH (1 MEDIUM, 4 LOW de IaC), Gitleaks 10 commits sin fugas, imagen `sha256:b6e546a6…` con 9 HIGH corregibles heredados de la base. Evidencia `H06-s010/runner-h063-result.json`.
- Pendiente de decisión antes de H06.4: endurecer el template o aceptar que el gate bloquee la referencia.

### S014 · 2026-11-30 · H06.2 build, lint y pruebas

- Pipeline del runner (`pipeline.mjs`): pasos por contenedor según política versionada; Yarn del repo Chaski montado de solo lectura; install con red y `--mode=skip-build`, resto sin red. Workspace movido a volumen Docker por intento (`volume.mjs`): el bind mount de Windows y el `noexec` por defecto de `--tmpfs` daban `permission denied: tsc`; tmpfs ahora con `exec`.
- Hallazgo corregido: el primer intento clasificaba un exit 128 de permisos como LINT_FAILED; ahora solo 1/2 son hallazgos y el resto es TECHNICAL_ERROR (prueba unitaria).
- Real: un job quedó ERROR/INVALID_JOB porque el backend en marcha no había recargado `templateVersion` (validación defensiva del runner); tras reiniciar, push sano → PASSED (6/6, 100 %, imagen `chaski-local/chaski-demo-items-s010:7cc3361d0e7f` = `sha256:eaa422e7…`, revisión = SHA); push `failing-test` → TESTS_FAILED (7 pruebas, 1 fallida), sin imagen. Evidencia `H06-s010/pipeline-jobs.json`.
- Verificación: runner 16/16 con Docker real (5 fixtures del pipeline, sonda, timeout) y 9/9 unitarias sin Docker; plugin backend 42/42 (+2 PG omitidas); lint 0 errores; tsc 0.
- Siguiente: H06.3.

### S013 · 2026-11-30 · H06.1 runner y aislamiento

- Commit previo de H04–H05 en rama `chaski/s010-h04-h05` (5405c3a), sin push.
- Backend: migración `engine_job.capability/runner_id/cancel_requested/started_at/finished_at` y tabla `chaski_runner`; `runner.ts` con token propio, claim por capacidad, heartbeat con cancelación y resultado con fencing; `pipeline.pr/merge` por SHA; fork → REJECTED; nuevo head → SUPERSEDED/cancel. Poller guarda `headRepoId`.
- Runner: `packages/chaski-runner` (Node puro), checkout aislado por SHA, contenedor `node:24.22.0-alpine@sha256:44fce696…` sin red/no root/read-only/cap-drop/límites, sonda de aislamiento, timeout/cancel con `docker kill`, redacción y limpieza del workspace. Lanzador `chaski/scripts/runner.mjs`.
- Real: rutas runner 401 sin token o con token falso; PR #1 de `chaski-demo-items-s010` reabierto → job ejecutado por `runner-local-1`, ISOLATION_VERIFIED (sin variables secretas, sin montajes extra, red BLOCKED). Dos pushes con runner detenido → SHA intermedio SUPERSEDED (HEAD_CHANGED); runner tomó solo el vigente. Evidencia `H06-s010/runner-jobs.json`.
- Verificación: plugin backend 44/44 con PostgreSQL; runner 8/8 incluidas 2 con Docker real (sonda y timeout); lint 0 errores; tsc 0; `yarn.lock` +8 líneas (workspace).
- Límites: cancelación de un job en ejecución no se forzó en real (heartbeat 10 s vs. sonda ~6 s); cubierta por pruebas. Siguiente: H06.2.

### S012 · 2026-11-30 · H04.1 escritura PR/status

- Clon distinto al de S009: sin `chaski/evidence` (ignorado), sin `node_modules`, Node global 22.18 y Docker detenido. `publication.json` reconstruido desde GET públicos (descripción del repo = operationId, HEAD main = SHA publicado).
- `node chaski/scripts/github-capabilities-demo.mjs` código 0: PR borrador #1 (`chaski/capability-probe`, head `e268b69f`) y status `chaski/capability-probe` success leído por GET. pullRequests/commitStatuses VERIFIED, qualityGate PENDING_H06, merged=false. Evidencia `H04-free/capabilities.json`.
- Permisos mínimos por operación documentados en `chaski/docs/publicacion-github.md`. Hallazgo: el token local es PAT clásico con scopes amplios (admin:org, admin:enterprise, delete_repo…); se recomienda fine-grained mínimo. No bloquea.
- Observado: `8f81d93` ya contiene código H05 (engine, poller, webhook, EnginePanel) y RepositoriesPanel para H04.3 sin registro de verificación en ESTADO.
- Entorno preparado con autorización del usuario: Node portátil 24.22.0 (SHA-256 oficial OK), `yarn install --immutable` (cpu-features opcional y better-sqlite3 YN0009; este último resuelto con prebuilt oficial), Docker Desktop recuperado renombrando carpetas de sockets AF_UNIX huérfanos, secreto OIDC regenerado contra el Keycloak local. Detalle en `chaski/docs/arranque-local.md`.
- H04.3: scripts demo parametrizados (`--name/--key/--evidence`, valores por defecto S009). Demo pública nueva `chaski-demo-items-s010`, operación `dfdc7a70-45b0-4823-882b-126ddd4689b7`, SHA `35022d92`. `repositories-ui-smoke` código 0: PENDING antes y VERIFIED después de `protect-demo`, UI = API, qualityGate PENDING_H06; viewer sin tarjeta y 404. Replay con otra tarea Scaffolder: misma operación/SHA, un solo repo en la org. Catalog 200, owner/system correctos, location fijada al SHA. Código descargado: install/build código 0, 6/6 pruebas, 100% cobertura, sin token en el entorno.
- Verificación: plugin backend 36/36, plugin frontend 3/3, backend 24/24, `yarn tsc` 0, lint frontend 0. Lint plugin backend código 1: 6 errores (no-nested-ternary, newline-after-import, consistent-return) en archivos H05; se corrigen en H05.1.
- H04 HECHO. Fallo real de Catalog no inducido; su reanudación se cubre con fixtures (H04.2). Siguiente: H05.1.
- H05 (código de `8f81d93`): lint corregido (no-nested-ternary, consistent-return, newline-after-import), job obsoleto CANCELLED→SUPERSEDED según contrato, claim ordenado por next_attempt_at. Nueva `engine.pg.test.ts` contra PostgreSQL local (base temporal creada y eliminada): T05 y concurrencia de 8 workers pasan.
- PR real #1 en `chaski-demo-items-s010` (rama `chaski/engine-probe`, borrador, no fusionado): opened → job SUCCEEDED; push → synchronized y segundo job; backend detenido, PR cerrado, reinicio → un `pr.closed`, 3 eventos/3 entregas DONE/2 jobs. `engine-ui-smoke` código 0 (developer ve eventos con correlationId, sin lease tokens, sin reintento; viewer 0 eventos).
- Verificación: plugin backend 38/38 con PG (36 + 2 omitidas sin PG), lint plugin backend 0 errores, tsc 0. H05 HECHO; merge real no probado por regla de no fusionar la demo. Siguiente: H06.1.

### S011b · 2026-11-30 · Perfil demo D017 conectado (línea paralela en main)

- Laboratorio en portal: escenarios success/failure/error, origen SIMULATED, sin scanners, status GitHub ni despliegue. PostgreSQL, claves idempotentes y conflicto 409.
- Bundles report.json/summary.txt sellados; hash externo en DB y auditoría transaccional encadenada de creación. API verifica integridad/alcance; UI descarga manifiesto JSON etiquetado.
- simulation-smoke OIDC real: tres escenarios, replay, integridad y descarga UI pasan; viewer ejecución 403 y lectura ajena 404. Evidencia H06-demo/runs.json. Primer intento expiró durante compilación; repetición tras arranque pasó.
- 43 pruebas backend y TypeScript pasan. Lint sin errores, con advertencia Supertest en prueba webhook. H06 demo cumplido; H07 parcial: faltan ZIP, verificador externo de auditoría, retención y prueba de reinicio.

### S010b · 2026-11-30 · Continuidad hasta H07 en curso (línea paralela en main)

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

### S019 · 2026-12-01 · H06.4 / H07 real local (en curso)

- Rama creada después de confirmar el pull: `chaski/h06-h07-real-evidence`, base `e0697a9`. No se modificó `main`.
- H06.4: resultado REAL_LOCAL del runner conectado al evaluador existente `gate.ts`; status `chaski/quality-gate` se publica por POST explícito para el SHA del job. Estado ERROR ante scanner ausente/incompleto, findings truncados, digest inválido o reportes faltantes. Incluye recuperación de sellado con endpoint autenticado.
- H07: migración `runner_evidence` y holds, ZIP determinístico de reportes estructurados, verificación de hashes/permisos en descarga, auditoría encadenada, retención/purga explícitas y panel REAL_LOCAL separado del laboratorio SIMULATED. Se omiten stdout/stderr crudos del bundle.
- Documentación actualizada junto con el código: hitos H06/H07, estado, `chaski/docs/calidad.md` y `chaski/docs/evidencias.md`.
- Verificación: TypeScript sin errores; lint backend 0 errores (una advertencia preexistente en `webhook.test.ts`); backend 6 suites/20 pruebas pasan con Node 24 antes de ampliar; luego `runner.test.ts` 7/7 (incluye sellado REAL_LOCAL, ZIP, hold idempotente, retención y purga) y gate mapping 5/5; portal `ChaskiHomePage` 2/2. Node 22 global no es compatible con el módulo nativo SQLite ya instalado; se usó el Node 24 portátil del repo. `git diff --check` limpio.
- Pendiente: aplicar migración en el backend activo y validar status real PASS/FAIL, recuperación y reinicio con PostgreSQL/runner. Docker Desktop no está disponible y no hay servicios escuchando en 5433/7008.
- Estado: H06.4 implementado, aún no verificado extremo a extremo; H07 real en curso. Próximo trabajo al tener Docker: iniciar perfil local, comprobar migración, ejecutar smokes reales y revisar status GitHub; mientras tanto continuar validaciones independientes.

## Verificación local del 4 de diciembre de 2026

Bloque H11/H12. Pruebas reales de Conftest, Function/Azurite y configuración/rollback de Nginx satisfactorias. Reproducción en PowerShell con los tres scripts de smoke de chaski/scripts documentados en el informe de bloqueantes.
### S036 · 2026-12-06 · Incorporar avances y preparar cierre

- `main` quedó fast-forward a `7bf99a0`, incorporando 33 commits. Árbol limpio; no se tocaron volúmenes.
- Se revisaron estados H06–H14 y S025–S035. Sus validaciones se preservan como evidencia histórica, no se afirman reejecutadas aquí.
- Docker Desktop estaba apagado al comenzar; se inició en la misma sesión y las validaciones posteriores constan en S037. H14 sigue PENDIENTE.
- Informe H06–H14 actualizado en `bloqueante/RESUMEN_H07_H11.md`, con tareas restantes, dependencia del PR #2 y comandos PowerShell.


### S037 · 2026-12-06 · Docker y smokes locales tras integrar main

- Docker Desktop Linux arrancó; imagen Backstage Node 24 reconstruida. PostgreSQL, Keycloak y Backstage saludables; frontend y health backend HTTP 200; volúmenes preservados.
- Backend: 18 suites pasaron, 78 tests pasaron, 3 omitidos (una suite skipped).
- Conftest/OPA 13/13; Function HTTP + Azurite Queue procesó un mensaje; APIOps seis checks pasan. Nginx acepta config válida y rechaza la inválida; revisar reporte de exit code PowerShell.
- No se ejecutó el E2E con merge de PR #2; requiere revisión humana. Actualizado informe de pendientes H06–H14.
