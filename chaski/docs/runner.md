# Runner local de Chaski

`packages/chaski-runner` es un proceso Node separado del backend (sin dependencias
npm). Reclama jobs con su propio token, prepara un workspace efímero por intento,
hace checkout del SHA exacto y ejecuta el código del servicio en un contenedor
aislado. Concurrencia 1.

## Preparar y arrancar (PowerShell o Bash desde la raíz)

```text
node chaski/scripts/runner.mjs --setup     # una vez: genera el token en .env (no se muestra)
node .yarn/releases/yarn-4.13.0.cjs run chaski:dev   # reiniciar el backend tras --setup
node chaski/scripts/runner.mjs             # bucle continuo; Ctrl+C para detener
node chaski/scripts/runner.mjs --once      # procesa un job y termina
```

`--setup` agrega `APP_CONFIG_chaski_runner_token` y `APP_CONFIG_chaski_runner_enabled=true`
al `.env` local. El lanzador pasa al runner **solo** ese token, la URL local del backend y
variables del sistema: nunca el PAT de GitHub ni secretos de PostgreSQL/Keycloak.

## Protocolo (H06.1)

| Ruta | Uso |
|---|---|
| POST `/api/chaski/runner/jobs/claim` | `{capabilities, version}` → job o 204 |
| POST `/api/chaski/runner/jobs/:id/heartbeat` | `{leaseToken}` → `{leaseUntil, cancel}`; 409 si el lease se perdió |
| POST `/api/chaski/runner/jobs/:id/result` | `{leaseToken, outcome, result}`; 409 si el lease venció (fencing) |

Cabeceras: `Authorization: Bearer <token del runner>` y `X-Chaski-Runner: <id>`.
Sin token, 401; runner deshabilitado, 503. No acepta sesiones de usuario ni el PAT.
El backend solo entrega jobs de capacidades permitidas (`chaski.runner.capabilities`,
por defecto `build`) con repositorio, SHA y límites validados desde su base de datos;
el runner no recibe URLs ni comandos libres. Lease de 30 s renovado cada 10 s.

- Un PR desde fork o con repo de origen desconocido crea el job como `REJECTED`.
- Un nuevo SHA, cierre o merge deja `SUPERSEDED` los jobs en cola de otros SHAs y
  marca cancelación en los que están corriendo (el heartbeat devuelve `cancel: true`
  y el runner mata el contenedor). Un resultado para un head que ya cambió se guarda
  como `SUPERSEDED`, nunca como vigente.
- Un lease vencido se reasigna con un intento nuevo; el resultado tardío del intento
  anterior recibe 409.

## Aislamiento

- Checkout: `git clone` completo (no shallow, para Gitleaks en H06.3) del repo público,
  sin configuración global del usuario, sin credential helper, sin hooks, sin symlinks
  y solo protocolo HTTPS. Se verifica que `HEAD` coincida con el SHA.
- Contenedor: imagen `node:24.22.0-alpine` fijada por digest, `--network none`,
  `--read-only` con `/tmp` tmpfs, `--cap-drop ALL`, `no-new-privileges`, usuario 1000,
  1 CPU, 1536 MiB sin swap, 256 procesos y 900 s. Solo se monta el workspace. Sin
  socket Docker, home, `.ssh` ni kubeconfig. Docker y git se lanzan sin secretos en
  su entorno.
- Primero corre una **sonda de aislamiento** dentro del contenedor: UID no root, sin
  socket Docker, sin montajes extra, root de solo lectura, red bloqueada y ninguna
  variable con nombre de secreto. Si falla, el job termina en ERROR y no se ejecuta
  código del servicio.
- El código vive en un **volumen Docker por intento** (`chaski-ws-<job>-<intento>`):
  semántica Linux (bits de ejecución) y ningún directorio del host montado en el job.
  Solo comandos de confianza (`docker cp`, `chown` con `CAP_CHOWN`) lo tocan como root.
- `/tmp` es tmpfs con `exec` (Yarn 4 crea allí sus envoltorios de binarios).
- Workspace y volumen se borran al terminar (`CHASKI_RUNNER_KEEP=1` los conserva).

## Build, lint y pruebas (H06.2)

Los comandos permitidos salen de la política versionada
[`chaski/policies/quality-gate.v1.json`](../policies/quality-gate.v1.json) según la
`templateVersion` de la operación (`microservice-v1` histórica o `microservice-v2`
vigente; mismos comandos), nunca del repositorio del
servicio. Yarn es el `yarn-4.13.0.cjs` del propio repo Chaski, montado de solo lectura.

| Paso | Red | Comando |
|---|---|---|
| install | bridge (egreso explícito) | `yarn install --immutable --mode=skip-build`, scripts de ciclo de vida deshabilitados |
| lint | none | `yarn lint` |
| build | none | `yarn build` |
| test | none | `yarn vitest run --coverage` con JUnit y `coverage-summary.json` |
| imagen | host | `docker build` del checkout del SHA, etiqueta `chaski-local/<repo>:<sha12>` y label `org.opencontainers.image.revision` |

Clasificación: `PASSED`, `LINT_FAILED`, `BUILD_FAILED`, `TESTS_FAILED`, `NO_TESTS`
(cero pruebas no es éxito), `COVERAGE_INSUFFICIENT` (umbral de la política: 80 %
líneas y ramas), `TECHNICAL_ERROR` (instalación fallida, reporte ausente/corrupto,
códigos de salida que no son hallazgos como 126/127/128) y `TIMEOUT`. Solo `PASSED`
construye imagen; su id (`sha256:…`) se guarda en el resultado. Cada paso registra
comando, red, código de salida, duración y cola de salida redactada. JUnit y
cobertura se conservan en `chaski/runtime/artifacts/<job>-<intento>/` con su digest;
el resultado incluye el digest de la política aplicada.

`lint` y `build` usan ambos `tsc` en esta plantilla: un error de tipos aparece como
`LINT_FAILED` antes de llegar a `build`. La imagen se construye con el Dockerfile del
repositorio en el Docker del host (BuildKit aísla los `RUN`, pero con red): límite
aceptado para repos demo autorizados. El alcance de cobertura lo define la
configuración de vitest del servicio; vigilar cambios de esa configuración queda
para el gate (H06.4).

Límite declarado: es aislamiento de contenedor para repos de demostración autorizados,
no un sandbox para código hostil multiusuario.

## Escáneres (H06.3)

Imágenes fijadas por digest en la política (`scanners`): Semgrep 1.131.0, Trivy 0.65.0 y
Gitleaks v8.28.0. Corren como UID 1000, sin capacidades, root de solo lectura y **sin
red**; el código se monta de solo lectura y la salida va a un volumen propio.

| Fase | Herramienta | Alcance | Salidas |
|---|---|---|---|
| fuente (antes de `install`) | Semgrep | reglas propias `chaski/policies/semgrep/chaski-rules.v1.yml` (sin registro remoto) | JSON, SARIF |
| fuente | Trivy fs | dependencias del lockfile (SCA) e IaC (Dockerfile, Helm) | JSON, CycloneDX, SARIF |
| fuente | Gitleaks | toda la historia alcanzable (`--log-opts=--all`, clon completo), `--redact` | JSON, SARIF |
| imagen (si se construyó) | Trivy image | `docker save` de la imagen del SHA | JSON, CycloneDX, SARIF |

- La base de vulnerabilidades de Trivy vive en el volumen `chaski-trivy-cache`; único
  paso con red (`--download-db-only`). Si tiene más de `dbMaxAgeHours` (72 h) la
  herramienta queda `ERROR`. El resultado registra `UpdatedAt` de la base.
- Severidad normalizada con mapeo explícito: Semgrep por `metadata.chaski-severity` de
  cada regla (nunca por su ERROR/WARNING); Trivy por su severidad, con `UNKNOWN` →
  `UNCLASSIFIED`; Gitleaks siempre `HIGH`. `UNCLASSIFIED` es error de evaluación en el gate.
- Salida ausente, vacía o JSON inválido, imagen de escáner no disponible o código de
  salida inesperado → herramienta `ERROR`, y el job queda `ERROR` (nunca «0 hallazgos»).
- Los hallazgos normalizados nunca incluyen el secreto. Se guardan completos en
  `chaski/runtime/artifacts/<job>/scans/findings.<fase>.json`; el resultado del job
  lleva resumen por severidad y hasta 40 hallazgos, con digest de cada archivo.
- Los hallazgos no deciden el estado del job: lo hace el gate (H06.4) con la política.

## Pruebas

```text
node --test packages/chaski-runner/test/*.test.mjs
```

Con `CHASKI_RUNNER_DOCKER_TEST=1` se ejecutan además, con Docker real, la sonda, la
terminación por timeout y el pipeline sobre fixtures declaradas del skeleton (sano,
prueba fallida, cero pruebas, cobertura baja, error de tipos) y los escáneres sobre
fixtures que disparan cada control (eval, `minimist@1.2.0`, Dockerfile sin `USER` y un
secreto sintético que solo existe en la historia) más el skeleton limpio. Requiere red
para `install` y la base de Trivy; tarda ~4 minutos. Protocolo backend: `plugins/chaski-backend/src/runner.test.ts`.
