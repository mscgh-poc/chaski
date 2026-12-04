# Calidad — H06 en desarrollo

## Estado tras la integración (D021)

El pipeline **real** local ya existe y es la ruta del gate H06: runner Docker local
(no registrado en GitHub), build/lint/pruebas, imagen por SHA y Semgrep/Trivy/Gitleaks
reales, sin Sonar y sin coste (D018–D021, guía [runner.md](runner.md)). En la rama
`chaski/h06-h07-real-evidence` ya está conectado a `gate.ts` y al status
`chaski/quality-gate`; falta validación real integrada de success/failure por SHA.
El laboratorio de abajo se conserva como complemento demostrativo SIMULATED.

## Laboratorio demo simulado (D017)

El usuario prioriza simulación económica. No instalar Sonar ni registrar runners
en GitHub. Los escenarios de éxito/fallo/error usarán origen SIMULATED visible,
sin ejecutar ni atribuir análisis a scanners. El laboratorio del portal permite
seleccionar repositorio y escenario, ejecutar, consultar resultados y descargar
el manifiesto tras verificar integridad. Se conserva el contrato del perfil real futuro;
no se exige implementarlo para esta demo ni se afirma que esté operativo.

Una decisión simulada no publica success en `chaski/quality-gate`, no autoriza
despliegues reales y no entra en métricas de análisis reales. Los repositorios,
catálogo y protección ya funcionando siguen siendo reales.

## API del laboratorio y evaluador de política

API demo: GET/POST `/api/chaski/simulations`, POST con `Idempotency-Key` y body
`{repositoryId, scenario}`; scenario es success, failure o error. Solo developer
y operator ejecutan, sobre repos accesibles ya publicados. La API fija origen,
SHA, decisión y `deploymentAllowed:false`; no acepta resultados del navegador.
Repetir clave/datos devuelve el mismo run; cambiar datos devuelve 409.
Prueba reproducible: `node chaski/scripts/simulation-smoke.mjs`, portal iniciado.

La política versionada inicial exige build, lint, tests, Semgrep, Trivy, Gitleaks y
SBOM; cobertura mínima 80%, tests no vacíos y ausencia de HIGH/CRITICAL. Cualquier
secreto detectado bloquea. Reportes ausentes, duplicados, de otro SHA, errores de
scanner y severidades desconocidas producen ERROR. Se vinculan SHA, digest de
imagen y hash de política. Las pruebas de esta función son fixtures aisladas.

El evaluador `gate.ts` por sí solo no es un pipeline: el protocolo runner, checkout
autorizado, contenedores aislados y escáneres normalizados ya están en el runner
(H06.1–H06.3). Los resultados incompletos/truncados y cualquier scanner ausente son
ERROR. El sellado contrasta los SHA-256 de los reportes nativos con los declarados por el runner. La publicación comprueba el manifiesto persistido del mismo job y SHA. Si la prueba falla antes de construir la imagen, la evidencia de esa decisión negativa utiliza el JUnit y los análisis de fuente. El estado real se publica al terminar el job y puede reintentarse mediante la ruta autenticada. El ZIP y las simulaciones mantienen `deploymentAllowed: false`.

Al reclamar un pipeline real en un repositorio gestionado, el backend publica `pending` si el SHA todavía carece del contexto `chaski/quality-gate`. Conserva el estado previo en reintentos. Si GitHub no responde, la ejecución local continúa y el backend intenta publicar el resultado al finalizar.
