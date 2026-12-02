# H10/H11 · propuestas y validación local

`POST /api/chaski/fix/proposals` está restringido a desarrollador/operador. Provider
`fixture` devuelve un ejemplo SIMULATED; no afirma corregir un hallazgo real.
Provider `ollama` está deshabilitado por defecto. Para habilitarlo se necesita Ollama
local en el host, un modelo previamente instalado y configuración backend:
`APP_CONFIG_chaski_fix_enabled=true`, `APP_CONFIG_chaski_fix_model=<modelo-local>`.
La única URL usada es `http://host.docker.internal:11434/api/generate`; no hay fallback
cloud ni descarga automática de modelos. No se debe exponer Ollama a Internet.

Contexto limitado a 8000 caracteres; valores conocidos de secretos del entorno se
redactan antes de enviar. No pegar credenciales. Timeout 60s y respuesta máxima 32 KiB.
Se exige respuesta JSON, diff textual de hasta 16 KiB, 3 archivos y 50 líneas cambiadas.
Solo archivos directos `src/*.ts`, sin rutas de auth/config/políticas/tests, cabeceras
de renombre, binarios ni instrucciones de supresión comunes. Conteos de hunks verificados.
El parser es conservador: no admite todos los formatos Git. No sustituye revisión
semántica ni `git apply --check`. Ninguna propuesta se aplica o ejecuta automáticamente.

`POST /api/chaski/operations/validate-manifests`, solo operador, acepta `{manifests:[]}`
con 1–20 objetos Kubernetes JSON. Valida Pod/Deployment/Service, namespaces Chaski,
labels, imagen por digest, recursos, no root, filesystem read-only, capacidades,
escalamiento de privilegios y volúmenes; incluye init/ephemeral containers.
Es análisis estático ejecutado realmente en el backend (`chaski-static-v1`), no OPA,
Conftest ni admission. Tampoco garantiza que todos los campos Kubernetes sean válidos.

## Pendiente real

`POST /api/chaski/operations/campaign-plans` prepara un plan persistente, auditado e
idempotente, solo operador. Body `{repositoryIds, image}` (hasta 20 repos y digest
OCI obligatorio), header `Idempotency-Key`. Fija el snapshot de SHA de los repos
gestionados visibles. Repetir la clave conserva el plan; cambiar parámetros devuelve
409. `PLAN_ONLY`, `dryRun=true`, `executionAvailable=false`: no consulta el registry,
no calcula lockfiles, no crea PR ni aplica cambios. La UI permite guardar ese plan.

H10: Ollama/modelo probado, vínculo con hallazgo, worktree aislado, `git apply --check`,
PR revisable y reanálisis completo por SHA. No hay remediación cerrada ni RF13 cumplido.
H11: campaña sobre dos repos con PRs idempotentes, rotación de credencial del workload
con rechazo de la anterior, políticas OPA/Conftest versionadas y validación real.
Las pantallas actuales permiten propuestas y validación; no simulan esas operaciones.
