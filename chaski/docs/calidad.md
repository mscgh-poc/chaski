# Calidad — H06 en desarrollo

## Perfil vigente: demo simulada (D017)

El usuario prioriza simulación económica. No instalar Sonar ni registrar runners
en GitHub. Los escenarios de éxito/fallo/error usarán origen SIMULATED visible,
sin ejecutar ni atribuir análisis a scanners. El laboratorio del portal permite
seleccionar repositorio y escenario, ejecutar, consultar resultados y descargar
el manifiesto tras verificar integridad. Se conserva el contrato del perfil real futuro;
no se exige implementarlo para esta demo ni se afirma que esté operativo.

Una decisión simulada no publica success en `chaski/quality-gate`, no autoriza
despliegues reales y no entra en métricas de análisis reales. Los repositorios,
catálogo y protección ya funcionando siguen siendo reales.

## Contrato del perfil real (fuera del alcance actual)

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

Esta función aún no constituye un pipeline operativo: faltan protocolo runner,
checkout autorizado, contenedores aislados, ejecución/normalización de scanners,
publicación del status de calidad y evidencia real de runs sano/fallido.
No se publica success ni se habilita despliegue a partir de estas pruebas unitarias.
