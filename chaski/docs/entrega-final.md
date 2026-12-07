# Entrega académica y guía operativa final · Chaski

> Política vigente D017/D021: soluciones gratuitas/locales primero, sin SonarQube ni runner registrado en GitHub. Los resultados `REAL_LOCAL` de los controles locales disponibles son la fuente del gate; los escenarios `SIMULATED` se mantienen etiquetados y nunca autorizan despliegues reales.

## 1. Qué es Chaski y qué se implementó sobre Backstage

Chaski extiende el monorepo Backstage `1.57.0` (`Node 24.22.0`, `Yarn 4.13.0`, PostgreSQL 16 y Keycloak 26.8.2 en Docker) con módulos propios de portal, automatización y gobierno:

- **Código propio de Chaski:**
  - `plugins/chaski`: portada operativa (`ChaskiHomePage`, `RepositoriesPanel`, `EnginePanel`, `RunnerEvidencePanel`, `SimulationPanel`, `DeliveryDemoPanel`, `AssistancePanel`, `MetricsPanel`).
  - `plugins/chaski-backend`: API `/api/chaski/*`, migraciones PostgreSQL, publicación recuperable GitHub, poller + motor outbox/leases, evaluador determinístico `gate.ts`, sellado ZIP/auditoría encadenada (`evidence.ts`, `evidenceExport.ts`), despliegue dev/QA/salud (`devDeployment.ts`, `qaPromotion.ts`, `devHealth.ts`), remediación acotada (`assistance.ts`), campañas y rotación local (`maintenance.ts`) y métricas (`metrics.ts`).
  - `packages/backend/src/modules/chaski-generate.ts`: acción Scaffolder `chaski:service:generate` para los tres arquetipos (`microservice`, `apiops`, `function`).
  - `packages/chaski-runner`: runner local independiente sin credenciales SCM ni secretos DB/OIDC (`--setup`, `--once`), aislamiento en contenedor sin red (`--read-only`, `--cap-drop ALL`, UID 1000) y escáneres reales (Semgrep, Trivy, Gitleaks).
  - `chaski/templates/*`, `chaski/policies/*`, `chaski/infra/*`, `chaski/scripts/*`: plantillas, reglas Semgrep/OPA-Conftest, generador Nginx controlado, verificadores y empaquetador.

## 2. Manual de desarrollador y operador

### Arranque y verificación diaria (Windows PowerShell + Docker Desktop Linux)

```powershell
# 1. Levantar la pila completa (conserva volúmenes existentes)
docker compose -p chaski-local --env-file .env -f chaski/infra/compose.yaml up -d --build

# 2. Comprobar estado saludable (frontend :3000, backend :7008, keycloak :8080, postgres :5433)
docker compose -p chaski-local --env-file .env -f chaski/infra/compose.yaml ps
Invoke-WebRequest http://127.0.0.1:7008/api/chaski/health -UseBasicParsing

# 3. Preparar y ejecutar runner local (solo la primera vez --setup)
node chaski/scripts/runner.mjs --setup
node chaski/scripts/runner.mjs --once

# 4. Verificación integral reproducible (checks reales; falla si cualquier control falla)
node chaski/scripts/verify.mjs
```

### Cuentas locales OIDC (Keycloak realm `chaski`, sin guest)

- `developer` (`group:default/chaski-development`): genera servicios desde Scaffolder, consulta repositorios propios, solicita propuestas Fix (`ollama`/`fixture`) y aplica diffs acotados como PR borrador (`chaski/fix/<id>`).
- `operator` (`group:default/chaski-operations`): ejecuta preflight GitHub, aplica holds/purga explícita de evidencia, valida manifiestos, crea/ejecuta campañas secuenciales (`concurrency=1`), rota secretos locales de workload y consulta auditoría.
- `approver` (`group:default/chaski-approvers`): aprueba promociones en el perfil demo/QA con separación respecto del solicitante.
- `viewer` (`group:default/chaski-viewers`): lectura restringida de catálogo; recibe `403`/`404` en operaciones mutantes o evidencias ajenas.

### Detención y recuperación segura (sin perder datos)

- **Detener preservando volúmenes:** `docker compose -p chaski-local --env-file .env -f chaski/infra/compose.yaml stop` (nunca usar `down -v`).
- **Recuperar sellado de evidencia:** `POST /api/chaski/evidence/runs/:id/recover` (idempotente).
- **Verificar bundle fuera de Chaski:** `node chaski/scripts/verify-evidence.mjs zip <archivo.zip> <recibo.json>`.
- **Empaquetar entrega académica sin secretos:** `node chaski/scripts/package-evidence.mjs`.

## 3. Matriz de trazabilidad (RF/RNF y pruebas T01–T27)

| ID | Requisito / Escenario | Origen | Estado | Evidencia principal |
|---|---|---|---|---|
| RF01 / T01 | Portal Chaski, arranque y persistencia tras reinicio | `REAL_LOCAL` | HECHO | `chaski:verify`, `verify-runner-run.mjs` antes/después reinicio |
| RF02 | Catálogo con owner, sistema, API y TechDocs | `REAL_LOCAL` | HECHO | `H02-H04`, entidades `chaski-demo-cierre-api-api` y `chaski-demo-cierre-fn` |
| RF03 / T02 | OIDC Keycloak y RBAC estricto en servidor | `REAL_LOCAL` | HECHO | `H10-H13-live/checks.json` (`viewer` 403/404) |
| RF04 / T03 | Plantillas Scaffolder con validación de entrada | `REAL_LOCAL` | HECHO | `chaski:template:smoke`, `benchmark-as-is-to-be.json` |
| RF05 / T04 | Publicación GitHub recuperable e idempotente | `REAL_GITHUB` | HECHO | `publish.test.ts` (9/9), `chaski-demo-cierre-ms`/`api`/`fn` |
| RF06 / T05–T06 | Poller + motor durable con leases/fencing PostgreSQL | `REAL_LOCAL` | HECHO | `engine.pg.test.ts` (3/3), `chaski-demo-cierre-ms` |
| RF07 / T07–T10 | Runner aislado + lint/build/tests/coverage + Semgrep/Trivy/Gitleaks | `REAL_LOCAL` | HECHO | Jobs `56e98b7c` (`TESTS_FAILED`) y `510ef5c1` (`PASSED`, 14 reportes) |
| RF08 | Gate determinístico por SHA y status `chaski/quality-gate` | `REAL_GITHUB` | HECHO | `pending`→`failure` (`ac2abb51`) y `pending`→`success` (`30643b0d`) |
| — (H06.5) | Perfil SonarQube opcional | `N/A` | OMITIDO_POR_PERFIL | Decisión D017/D021 |
| RF09 / T11–T12 | ZIP determinístico, recibo externo, holds, auditoría y `viewer` 404 | `REAL_LOCAL` | HECHO | `verify-runner-run.mjs`, `H10-H13-live/checks.json` |
| RF10 / T13–T14 | Kubernetes local `kind`, GitOps bare y merge→dev HEALTHY | `REAL_LOCAL` | HECHO | Merge PR #2 (`cf68a2e0`), `pipeline.merge` `753ea22c` PASS, GitOps `67a9c652`, `chaski-dev` `HEALTHY` en `kind-chaski-lab` (S039) |
| RF11–12 / T15–T18 | DAST OWASP ZAP aislado, promoción QA/prod-local por digest y rollback auto | `REAL_LOCAL` + `SIMULATED` | HECHO | ZAP 2.16.1 Baseline+API `PASS` (`94b42b5a…`) + negativo `FAIL` (`85697efb…`), `chaski-qa` (`446de220`) y `chaski-prod-local` (`82db71c7`) `HEALTHY` con aprobación distinta `approver`, recuperación 14,5 s (S030/S034/S039) |
| RF13 / T19–T21 | Chaski Fix (`llama3.2:latest` + `fixture`), guardrails, PR borrador y escalado | `REAL_LOCAL` + `SIMULATED` | HECHO | `H10-H13-live/checks.json` (`ollama` 200, guardrail 400, PR #2, escalado 409) + reanálisis |
| RF14 / T22–T24 | Campaña secuencial 2 repos (incl. parcial), rotación secreta local y Conftest/OPA | `REAL_LOCAL` | HECHO | `H10-H13-live/checks.json`, T22 parcial, rotación v1→v3, Conftest 13/13 |
| RF15 / T25 | Tres arquetipos (`microservice`, `apiops`, `function`), Azurite, `NOT_APPLICABLE` y Nginx HTTP | `REAL_LOCAL` | HECHO | `function-smoke`, `apiops-smoke` (6 checks), `gateway-smoke` (`/v1/`+`/v2/`+rollback), `gate.test.ts` |
| RF16 / T26 | Métricas trazables (`metrics.ts`), CSV/JSON, `NO_DATA` y aislamiento de orígenes | `REAL_LOCAL` + `SIMULATED` | HECHO | `metrics.test.ts` + cohorte real `prod-local` viva (`deploymentFrequency: 0.1429`, `leadTime: 0.34 min`, `changeFailureRate: 0%`, `pipelineMedianSeconds` vivo, CSV=JSON, S038–S039) |
| RF17 / T27 | Verificador reproducible `chaski:verify --require-kind`, T27 aislado, benchmark 3x y paquete ZIP | `REAL_LOCAL` | HECHO | `H14-verify/report.json` (`kind-cluster: PASS`), `H14-t27/report.json`, `H14-benchmark/as-is-to-be.json`, `chaski-entrega-academica.zip` |

## 4. Comparación AS-IS vs TO-BE medida (3 repeticiones)

Medición ejecutada en el mismo equipo (`win32 10.0.26300 x64, 20 vCPU`) mediante `node chaski/scripts/benchmark-as-is-to-be.mjs`, comparando la creación equivalente de un microservicio Node 24 (`package.json`, `yarn.lock`, `Dockerfile`, Helm, tests y `catalog-info.yaml`, sin publicación remota):

| Modalidad | Repeticiones (ms) | Media (ms) | Mín / Máx (ms) | Desv. estándar (ms) | Pasos humanos | Riesgo de inconsistencia |
|---|---|---|---|---|---|---|
| **AS-IS** (copia/edición archivo por archivo por script local sin editor humano) | `43, 25, 25` | `31.0` | `25 / 43` | `10.4` | `9` pasos discretos | Alto (slug, owner, lockfile y catálogo editados manualmente) |
| **TO-BE** (`Chaski Scaffolder chaski-microservice`, `publish=false`, con OIDC + checkpoint PostgreSQL) | `628, 562, 576` | `588.7` | `562 / 628` | `34.8` | `1` formulario validado | Nulo dentro de plantilla (validación en servidor) |

- **Reducción medida de pasos humanos:** `88.9 %` (`9 → 1`).
- **Interpretación honesta:** Los «3–5 días» citados en el informe académico base corresponden a contexto empresarial referencial, no a una medición base de este laboratorio. Al automatizar el AS-IS mediante script local de disco (sin escritura manual en editor ni validaciones HTTP/DB), su duración en milisegundos es menor que la invocación autenticada OIDC + transacción/checkpoint PostgreSQL del Scaffolder; la ganancia verificable del TO-BE en esta medición radica en la reducción del `88.9 %` de pasos discretos, la persistencia auditada y la eliminación de errores de configuración manual.

## 5. Limitaciones aceptadas y contexto del laboratorio

1. **Cuenta única de GitHub en la demo pública:** Al operar el laboratorio con una única cuenta GitHub (`lightbluedev05`), la fusión del PR #2 de `mscgh-poc/chaski-demo-items-v2` la ejecutó el administrador del repositorio para completar el E2E real; la separación de identidades (`developer` vs `approver`) quedó verificada de forma estricta en OIDC Keycloak para las promociones `qa → prod-local`.
2. **Alcance local:** No se utiliza Azure Cloud, Azure Key Vault, SonarQube/SonarCloud, Argo CD ni almacenamiento WORM externo; todas las rutas gratuitas/locales quedan documentadas con sus límites reales conforme a D017/D021.
