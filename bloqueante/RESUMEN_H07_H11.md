# Bloqueos encontrados y trabajo pendiente · H07–H12

## Actualización del 7 de diciembre de 2026 (S039 · Cierre total H08, H09, H13 y H14)

- **Resuelto y cerrado en vivo en `kind-chaski-lab` con `pwsh 7.7.0`:**
  - **H08.3 (`HECHO`):** fusionado PR #2 de `mscgh-poc/chaski-demo-items-v2` (`cf68a2e0`), runner local `pipeline.merge` `753ea22c` `PASS` (14 artefactos nativos, digest `sha256:94ee5c45…`), `dev-deployment.mjs` confirmó `chaski-dev` `HEALTHY` (GitOps `67a9c652`).
  - **H09.1–H09.2 (`HECHO`):** implementado `dast_run` + `real_promotion` (migración `20261214000000_dast_and_promotions.js`), `zap-dast.ps1` (OWASP ZAP 2.16.1 fijado por digest `sha256:7840969c…`, Baseline+API Scan `PASS` `94b42b5a…` y negativo `FAIL` `85697efb…`), `kind-promote.ps1` y `h09-promote-e2e.mjs` verificando promoción por digest en `chaski-qa` (`446de220`, `HEALTHY`), bloqueo de autoaprobación/mismatch (`403`/`409`), aprobación distinta `approver` y `chaski-prod-local` (`82db71c7`, `HEALTHY`).
  - **H13 (`HECHO`):** `metrics.ts` enlazado a `dev_deployment` y `real_promotion`; `GET /metrics` y exportación CSV sobre `prod-local` (`REAL_LOCAL`) devuelven `OK` (`deploymentFrequency: 0.1429`, `leadTime: 0.34 min`, `changeFailureRate: 0%`) manteniendo `SIMULATED` aislado.
  - **Sin bloqueos vigentes.**

## Actualización del 6 de diciembre de 2026 (S038)

### Implementación completada por la IA en S038
- Reparado `chaski/scripts/gateway-smoke.ps1` (manejo de stderr en Windows PowerShell 5.1, rollback y tráfico HTTP paralelo `/v1/` + `/v2/`) y exit code de `chaski/scripts/iac-policy-smoke.ps1`.
- Corregida publicación de `chaski-apiops` y `chaski-function` (`chaski-generate.ts` + `publish.ts` con `catalog-info.yaml` y entidad `API` OpenAPI) y corregido `applyFixProposal` en `assistance.ts` (`400 REJECTED_BY_GUARDRAILS`).
- Corregido `router.ts` para guardar secretos rotados en `chaski/runtime/secrets/` (fuera de `chaski/evidence/`) y conectados botones reales en `AssistancePanel.tsx`.
- Creados entregables H14: `chaski:verify` (`verify.mjs` + `verify.test.mjs`), `t27-clean-repro.mjs`, `benchmark-as-is-to-be.mjs`, `chaski:evidence:package` (`package-evidence.mjs`) y `chaski/docs/entrega-final.md`.

### Evidencia ejecutada en vivo (S038)
- **H06–H07:** `chaski-demo-cierre-ms` publicado/protegido; runner real ejecutó `TESTS_FAILED` (`ac2abb51` → GitHub `failure`) y `PASSED` (`30643b0d` → GitHub `success`, 14 reportes nativos, 0 hallazgos en imagen), verificación `verify-runner-run.mjs` antes/después de reiniciar PostgreSQL/Backstage, hold idempotente y bloqueo `viewer` 404.
- **H10:** Ollama real `llama3.2:latest` (`200 REAL_LOCAL`), `fixture` (`SIMULATED`), guardrail `400 REJECTED_BY_GUARDRAILS`, PR borrador `#2` (`chaski/fix/cf713799`) con reanálisis del runner local (`0a823e04`, `PASSED`) y escalado `409 FIX_ESCALATED`.
- **H11:** campaña secuencial sobre 2 repos con replay idempotente + fallo parcial T22 (`chaski-demo-cierre-api`), rotación local v1→v3 (nueva aceptada/anterior rechazada) y Conftest/OPA 13/13.
- **H12:** 3 templates publicados/catalogados (`API` OpenAPI 3.0.3 y `function`), Function+Azurite OK, APIOps 6/6, `NOT_APPLICABLE` con razón y Gateway Nginx HTTP `/v1/`+`/v2/`+rollback OK.
- **H13:** métricas `REAL_LOCAL`/`SIMULATED` aisladas, CSV=JSON (`pipelineMedianSeconds: 62.7`, `NO_DATA` sin deploys).
- **H14:** `chaski:verify`, T27 clon limpio, benchmark AS-IS/TO-BE (3 repeticiones) y ZIP académico verificable sin secretos.

### Dependencia del usuario / entorno y limitaciones aceptadas
1. **Revisión humana del PR #2** en `mscgh-poc/chaski-demo-items-v2`: sigue abierto esperando aprobación y merge humano (la IA no autoaprueba ni autofusiona).
2. **`pwsh 7.3+` y `kind` ausentes en este host Windows:** `kind-cluster` queda `BLOCKED` en `chaski:verify`; por ello **H08**, **H09** y la cohorte `prod-local` de **H13** permanecen `PARCIAL` hasta ejecutarse tras el merge en un equipo con `pwsh 7.3+` y `kind`.
3. **Servicios cloud no contratados:** todo corre en local/Free Tier conforme a D017/D021.

## Actualización del 4 de diciembre de 2026

S025 reemplaza el diagnóstico de runner ausente: PostgreSQL y Docker están activos y se verificaron cuatro jobs de demo. Continúa pendiente Ollama para H10. Los detalles de SHA, estados y pendientes de rama figuran en prompts/estado/SESIONES.md.

Fecha: 2026-12-02. Este documento distingue funciones implementadas de aceptación
real pendiente. Avanzar hasta H11 no significa que los cinco hitos estén HECHO.
No se cambiaron visibilidades de repositorios, no se borraron volúmenes y no se
contrataron servicios. Las demos no autorizan despliegues ni gates reales.

H08.1 y H08.2 se verificaron en S027 y S028. S029 implementó el trabajador y su estado en el portal. Para verificar el despliegue completo hace falta que una segunda identidad apruebe un PR de la demo v2 y que se fusione conforme a su protección.

S030 verificó sondas y retorno por Git de H09.3 con una caída controlada en dev local. El merge real de H08.3, DAST y la promoción real siguen pendientes.

S031 verificó tres rutas HTTP del digest de dev y detectó la ausencia de nosniff. Se corrigió la plantilla. S032 desplegó la imagen corregida con gate PASS y confirmó nosniff en las tres rutas HTTP. La promoción real a QA y el recorrido de despliegue por merge siguen pendientes.

S033 comprobó la consulta de requisitos de QA con OIDC y el SHA real. Siguen pendientes un merge aprobado de la demo y la evidencia de ejecución apta para promoción.

S034 mostró los incidentes reales de dev en el portal, con permisos por repositorio. La promoción real a QA y el despliegue disparado por un merge de la demo siguen pendientes.

## Lo entregado

| Hito | Implementado | Estado de aceptación |
|---|---|---|
| H07 | Sellado, hashes, ZIP, auditoría, permisos, retención, holds, recibo externo y UI REAL_LOCAL; corrección de listado API | Demo SIMULATED validada en vivo; real PARCIAL |
| H08 | Flujo persistente de entregas SIMULATED, idempotencia, evidencia protegida y revisiones | Perfil demo implementado; Kubernetes/GitOps real PENDIENTE |
| H09 | Promociones demo con DAST sintético, aprobación distinta/vigente/por sujeto, fallos y rollback/escalado terminal | Perfil demo implementado; DAST/recuperación real PENDIENTE |
| H10 | Provider fixture explícito, adaptador Ollama local opcional, respuesta acotada, parser conservador de diffs, pantalla de propuestas | PARCIAL; ninguna propuesta aplicada ni PR generado |
| H11 | Validador estático local de manifiestos y plan persistente/auditado de campaña sobre repos gestionados | PARCIAL; sin ejecución de campaña, rotación ni OPA |

## Bloqueos del entorno encontrados

1. **Node 22 de Windows incompatible con dependencias nativas existentes.** Resuelto
   para la aplicación con Node 24.22.0 dentro de Docker. Para pruebas cuando Docker
   no está disponible se usó el Node 24 portátil ya instalado; el arranque de la
   aplicación no depende de él.
2. **Docker Linux dejó de responder durante esta sesión. RESUELTO.** Se inició
   Docker Desktop y se comprobaron las migraciones PostgreSQL y pantallas nuevas.
   El smoke con operator/approver/viewer verificó idempotencia, promoción demo,
   aprobación por otra identidad, permisos y replay de un plan sobre dos repos.
3. **La base de este equipo no tiene pipelines reales.** Tiene dos demos y un job
   de contrato; no está habilitado/configurado el token del runner. Los resultados
   históricos de otra máquina no existen aquí y no se fabricaron para cerrar H07.
4. **Ollama no está configurado en Chaski.** El provider permanece deshabilitado
   por defecto. Hace falta un modelo local disponible y probar una propuesta real.
   No se descarga un modelo ni se usa cloud como fallback.

## Trabajo de implementación que todavía falta (no es algo que el usuario deba programar)

- **H07:** transportar y sellar los reportes nativos completos del runner (JUnit,
  SARIF, CycloneDX), obtener runs reales sano/fallido y comprobar recuperación en
  PostgreSQL. Los bundles actuales reales contienen resumen estructurado, no todos
  los artefactos nativos. Añadir auditoría de los demás eventos de producto existentes.
- **H08:** instalar/preparar kind, kubecontext/RBAC restringidos, cargar imagen por
  digest, Git bare local y reconciliador de estado deseado, detectar/corregir drift,
  merge→pipeline→deploy y comprobar HTTP/version/SHA. Nada de esto se sustituye por
  estados SIMULATED.
- **H09:** ZAP Baseline y API Scan reales en instancia aislada, allowlist de destinos
  y redirects; promoción de imagen sin reconstruir; aprobación ligada también a
  política/configuración; sondas de 10 segundos, warmup/cooldown, incidentes y rollback
  GitOps real. No se midió recuperación <2 minutos.
- **H10:** contexto vinculado a un hallazgo del runner, provider Ollama probado,
  worktree seguro y `git apply --check`, aplicación revisable, rama/PR sin automerge,
  reanálisis completo y escalado de intentos fallidos. El parser actual revisa forma,
  rutas y límites; no garantiza por sí mismo corrección semántica del parche.
- **H11:** transformar el plan en diffs/lockfiles reales y PRs idempotentes por repo,
  ejecución secuencial con resultados parciales; rotación de una credencial de workload
  con prueba nueva/antigua; políticas OPA/Conftest y pruebas reales. El validador
  `chaski-static-v1` no se presenta como OPA ni admission controller.

## Qué debe aportar el usuario

- Mantener Docker Desktop Linux disponible; ya comprobado en esta sesión.
- Para probar Ollama: nombre de un modelo local instalado y accesible desde Docker.
- Credenciales se mantienen en `.env` local; **no enviar tokens por chat**. La
  configuración del runner y demás implementación pendiente puede prepararla el agente.
- No se requiere plan de pago ni una decisión nueva para continuar: D017 permite
  demos y D021 exige resultados reales cuando están disponibles. Ambos estados
  se mantienen separados.

## Comprobaciones realizadas

- TypeScript y lint del frontend pasan; backend sin errores de lint (una advertencia
  preexistente en `webhook.test.ts`). 13 pruebas dirigidas backend y 2 frontend pasan.
- Imagen Docker reconstruida con el código nuevo y Backstage recreado sin tocar
  los volúmenes. PostgreSQL, Keycloak y Backstage saludables; 3000/7008 HTTP 200.
  Las mismas 13 pruebas backend pasan dentro de la imagen final.
- `delivery-smoke.mjs` pasa dentro de Docker con OIDC real y PostgreSQL. Los pasos
  de entrega y DAST son SIMULATED; los permisos, transacciones y validaciones sí se
  ejecutan. Evidencia local: `chaski/evidence/dev-sessions/H07-H11/checks.json`.
- No se hizo push ni PR: los cambios siguen en la rama local existente junto con
  los cambios de Docker. No se ejecutó rebase sobre el árbol de trabajo modificado.

## Reproducción PowerShell

```powershell
docker compose --env-file .env up -d --build
docker compose ps
Invoke-RestMethod http://localhost:7008/api/chaski/health
docker compose exec -T -e CI=true backstage node .yarn/releases/yarn-4.13.0.cjs --cwd plugins/chaski-backend backstage-cli package test --runInBand --watch=false --runTestsByPath src/deliveryDemo.test.ts src/assistance.test.ts src/runner.test.ts
```

La reconstrucción aplica las migraciones `delivery_demo` y `maintenance_plan` sin
borrar tablas existentes. No ejecutar `down -v`. Ver [entregas demo](../chaski/docs/entregas-demo.md),
[Fix/operaciones](../chaski/docs/fix-operaciones.md) y [Docker local](../chaski/docs/docker-local.md).

## Avance H12

2026-12-02. Se conserva el nombre de este archivo a petición del usuario.
**H12.2 PARCIAL:** base APIOps ejecutable en
[`chaski/templates/apiops/skeleton`](../chaski/templates/apiops/skeleton/README.md).
OpenAPI 3.0.3, base/revisión versionadas, ejemplos, Spectral 6.15.0 y oasdiff 1.41.0
fijados por digest. Los controles reales corren sin red en contenedores efímeros,
sin secretos, montando únicamente el skeleton en solo lectura. No duplican los
servicios ni usan puertos de la pila principal; no requieren Node Windows.

La política bloquea cambios incompatibles y regresiones de versión. Un major nuevo
requiere opción explícita y rutas `/vN/`, y queda `NEW_MAJOR_REQUIRES_REVIEW`;
no se aprueba automáticamente ni se despliega. Hay API HTTP real de referencia y
prueba de respuesta contra su contrato/ejemplo, limitada a este skeleton.

**Falta implementar (no requiere que el usuario lo programe):**

- H12.1: Function TypeScript, runtime soportado comprobado y Azurite HTTP/Queue.
- H12.2: Template Scaffolder, owner/catálogo/API Docs, DevContainer y publicación
  trazable; gate/pipeline por arquetipo y base obtenida de versión publicada.
- H12.3: Nginx controlado, validación previa a recarga, rutas versionadas paralelas,
  prueba extremo a extremo y rollback. Ningún gateway se presenta como entregado.
- T25 y el cierre de los tres arquetipos permanecen pendientes; los controles
  locales de fixtures no publican un quality-gate GitHub ni sustituyen H06/H07.

**Qué aportar:** nada adicional para esta unidad; Docker Linux funciona. No hay
bloqueo externo nuevo ni se requiere Azure, credenciales nuevas o plan de pago.

Reproducción desde la raíz, Windows PowerShell:

```powershell
& ./chaski/templates/apiops/skeleton/Test-Contract.ps1
& ./chaski/scripts/apiops-smoke.ps1
```

Resultados de pruebas locales en `chaski/evidence/dev-sessions/H12.2/` (ignorado).

**Validado:** `Test-Contract.ps1` terminó correctamente. El smoke pasó 6 checks:
Spectral base/revisión, compatibilidad, eliminación incompatible rechazada,
ejemplo inválido rechazado y ejecución Node (2 tests: HTTP y política de versión).
La eliminación falló por `api-path-removed-without-deprecation`, no por ausencia de
la herramienta. Todo ejecutado en Docker; sin publicación de status ni despliegue.

## Avance S024 (2026-12-02 · rama `chaski/h06-h13-avance`, sin Docker Desktop)

- **H06.4 / H07:** implementado transporte de artefactos nativos (`POST /api/chaski/runner/jobs/:id/artifacts`, whitelist de reportes JUnit/Coverage/Semgrep/Trivy/Gitleaks/CycloneDX, verificación SHA-256), sellado en ZIP `REAL_LOCAL` y auditoría encadenada compartida (`repository.published`, `quality_gate.published`, `fix.*`, `maintenance.*`, `secret.rotated`).
- **H10 / H11:** migración `20261211000000_fix_and_ops.js`; aplicación estricta de unified diff y PR borrador en `chaski/fix/<id>` sin automerge (`POST /fix/apply`, con escalado anti-bucle); ejecución secuencial idempotente de campañas (`POST /operations/campaign-plans/:id/execute`, concurrency=1); rotación local de credencial de workload (`POST /operations/secrets/rotate`, secreto fuera de Git); políticas reales OPA/Conftest (`chaski/policies/iac/workload.rego` + `chaski/scripts/iac-policy-smoke.ps1`). Se respeta bloqueo de Ollama ausente.
- **H12:** registrados los 3 templates en Scaffolder (`chaski-microservice`, `chaski-apiops` con entidad `API` OpenAPI, `chaski-function` HTTP + Azurite Queue); soporte `NOT_APPLICABLE` con razón explícita en `gate.ts`; generador controlado de Gateway Nginx (`chaski/infra/gateway/render-nginx.mjs` + `chaski/scripts/gateway-smoke.ps1`).
- **H13:** motor trazable `metrics.ts` (`chaski-metrics-v1`), API `GET /metrics` y `GET /metrics/export` (CSV/JSON), pruebas exactas del caso numérico de `H13_METRICAS.md` y panel `MetricsPanel.tsx` en el portal.

### Comandos pendientes al encender Docker Desktop (PowerShell)

```powershell
# 1) Levantar pila y aplicar migraciones (incluye 20261211000000_fix_and_ops)
docker compose --env-file .env up -d --build

# 2) Correr pruebas SQLite/Node 24 completas en contenedor (incluye runner.test.ts)
docker compose exec -T -e CI=true backstage node .yarn/releases/yarn-4.13.0.cjs --cwd plugins/chaski-backend backstage-cli package test --runInBand --watch=false

# 3) Smokes reales H11.3 (Conftest), H12.1 (Function + Azurite) y H12.3 (Gateway Nginx)
& ./chaski/scripts/iac-policy-smoke.ps1
& ./chaski/scripts/function-smoke.ps1
& ./chaski/scripts/gateway-smoke.ps1
```

## Verificación local del 4 de diciembre de 2026

Ejecutados iac-policy-smoke.ps1, function-smoke.ps1 y gateway-smoke.ps1. Se corrigieron la compatibilidad Rego, la firma local de Azurite y la resolución del upstream durante nginx -t sin red. Los pendientes de campañas, Scaffolder y tráfico del Gateway permanecen abiertos.

## H06–H14: avance integrado y plan de cierre (2026-12-06)

`main` local está actualizado a `7bf99a0` (fast-forward de 33 commits); árbol limpio. El compañero integró código y sesiones S025–S035. Docker estaba apagado al iniciar S036; luego se inició y los resultados posteriores constan en “Validación tras reactivar Docker”.

### Trabajo para completar

- H06–H07: levantar Docker, ejecutar suite backend y runner real; validar status requerido sobre SHA de merge y ZIP nativo/recibo desde PostgreSQL.
- H08–H09: PR #2 de `mscgh-poc/chaski-demo-items-v2` está listo para revisión; después de aprobación humana, comprobar `pipeline.merge`, gate del SHA final, despliegue HEALTHY por digest y preflight/promoción QA. No autoaprobar/fusionar.
- H10: validar `POST /fix/apply` con OIDC y PR borrador; Ollama real requiere un modelo local instalado, sin servicio pagado.
- H11: probar campaña secuencial y rotación, confirmando rechazo del valor anterior sin imprimir secretos.
- H12: conectar los tres templates con catálogo, API Docs, gate y tráfico HTTP; los smokes de Function/Azurite y Nginx están descritos en S035.
- H13: probar dashboard/export sobre una cohorte real de deployments/promociones; la muestra actual no cubre escenarios completos.
- H14: T27 desde directorio aislado; `chaski:verify` que resuma checks reales; matriz requisitos/evidencias; tres repeticiones AS-IS y TO-BE comparables; paquete ZIP con hashes, sin `.env`, secretos, volúmenes, `node_modules` ni fuentes upstream innecesarias.

### Qué depende del usuario

1. Docker Desktop ya quedó iniciado y los servicios se comprobaron en S037.
2. Aprobar revisión independiente y fusionar PR #2 de la demo v2 para habilitar el E2E real a dev. El asistente no debe aprobar ni fusionar por el usuario.
3. Instalar un modelo Ollama gratuito local solo si requiere validar inferencia real H10. No compartir tokens por chat.

No hace falta contratar servicios. Mantener los volúmenes y no usar `docker compose down -v`.

### Próxima secuencia (Windows PowerShell)

```powershell
docker compose --env-file .env up -d --build
docker compose ps
docker compose exec -T -e CI=true backstage node .yarn/releases/yarn-4.13.0.cjs --cwd plugins/chaski-backend backstage-cli package test --runInBand --watch=false
& ./chaski/scripts/iac-policy-smoke.ps1
& ./chaski/scripts/function-smoke.ps1
& ./chaski/scripts/gateway-smoke.ps1
```

`chaski:doctor` verifica prerequisitos de arranque, no sustituye el verificador de aceptación H14 que aún falta. H14 permanece PENDIENTE hasta reproducir la matriz y T27; los hitos PARCIAL no se elevan solo por tener implementación.

## Validación tras reactivar Docker · 2026-12-06

Docker Desktop Linux está disponible. `docker compose --env-file .env up -d --build` reconstruyó Backstage sobre Node 24 y preservó PostgreSQL/Keycloak. Los tres servicios quedaron saludables; frontend y health backend respondieron HTTP 200.

- Suite backend completa: 18 suites pasaron, 78 tests aprobados y 3 omitidos; una suite se reporta como skipped por el runner.
- H11.3 Conftest/OPA: 13 controles pasaron; manifiesto sano aceptado y manifiesto inseguro rechazado.
- H12.1: Function HTTP recibió un mensaje real de Azurite Queue y lo procesó una vez; smokes crearon y retiraron sus contenedores/red efímeros.
- H12.2: seis checks pasan (Spectral base/revisión, compatibilidad oasdiff, breaking change rechazado, ejemplo inválido rechazado y 2 pruebas HTTP/política).
- H12.3: nginx -t de config válida pasó; config inválida fue rechazada (línea `server` fuera de contexto). La salida de diagnóstico de Docker aparece como NativeCommandError en PowerShell, aunque el smoke siguió al control siguiente; revisar exit code del script al repetir.
- Backstage quedó saludable después de los smokes. No se ejecutó E2E GitHub merge→dev porque depende de revisión humana del PR #2.

Esto verifica unidades separadas, no cierra por sí solo H06–H14. El resto de tareas y lo que depende del usuario permanece en la sección anterior.

Actualización adicional: se reprodujo el error PowerShell en `gateway-smoke.ps1`: Windows PowerShell convierte stderr de `docker run` (esperado al validar config inválida) en NativeCommandError antes de evaluar `$LASTEXITCODE`. El ajuste inicial a `$PSNativeCommandUseErrorActionPreference = $false` no basta en este host; el smoke aún aborta en ese paso. Pendiente capturar stderr sin invocar el tratamiento de errores nativos (por ejemplo, wrapper `cmd.exe /c` con argumentos estáticos o `Start-Process` y código de salida explícito), luego repetir y verificar rollback. No se marca H12.3 cerrado por este intento.
