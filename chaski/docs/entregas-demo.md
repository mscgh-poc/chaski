# Entregas H08/H09 · perfil SIMULATED

La política D017 permite demostrar flujos costosos. Este módulo persiste escenarios
de entrega y promoción; no ejecuta Kubernetes, ZAP, sondas HTTP ni rollback real.
Cada respuesta fija `origin=SIMULATED`, `deploymentAllowed=false`, `scannerExecuted=false`
y `runtimeUrl=null`. Nunca publica un gate GitHub ni habilita despliegues reales.

`POST /api/chaski/delivery-demos`, con `Idempotency-Key` y `{sourceRunId}`, requiere
un escenario SIMULATED PASS visible, verifica su evidencia y crea un hold permanente.
Un reintento con la misma clave devuelve la misma entrega; otra fuente devuelve 409.
`GET /api/chaski/delivery-demos` lista entregas visibles. Operadores y aprobadores
ven las entregas demo; los demás requieren alcance del repositorio.

`POST /api/chaski/delivery-demos/:id/actions` recibe `{action, revision}`; las acciones
usan comparación de revisión para rechazar actualizaciones viejas. Todo cambio se
registra en la cadena de auditoría de evidencias.

Secuencia: `reconcile` → VERIFYING; `healthy` → HEALTHY; `dast-pass`/`dast-fail`/
`dast-error` establecen un resultado sintético; `qa` requiere HEALTHY y DAST PASS.
El cambio de entorno invalida DAST. En QA, repetir `healthy` y `dast-pass` permite
`request-production`. `approve` requiere rol aprobador, otra identidad, `subjectDigest`
exacto y solicitud de menos de 15 minutos. Cualquier cambio de revisión invalida
acciones anteriores. El digest identifica evidencia de simulación, no una imagen OCI.

Tres acciones `failure` consecutivas producen ROLLED_BACK si hay una entrega previa
saludable del mismo repositorio/entorno, o ESCALATED si no existe. Esos estados son
terminales: no hay bucle de rollback. Son observaciones manuales de demo; no se afirma
medición de intervalos de 10 segundos ni recuperación de un servicio real.

## Falta para los hitos reales

H07: incorporar reportes nativos completos del runner (SARIF, CycloneDX, JUnit),
sellar runs reales sano/fallido y demostrar su persistencia en la base de este equipo.
H08: kind, RBAC/kubecontext permitido, carga por digest, repo GitOps local,
reconciliador/drift, merge→deploy y evidencia HTTP del workload.
H09: ZAP pasivo/activo aislado, allowlist/redirects, promoción de imagen sin reconstruir,
aprobación real ligada a configuración/política, sondas periódicas y rollback GitOps.
Los estados del perfil SIMULATED no cumplen esos criterios reales.
