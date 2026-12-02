# Contratos, datos y consistencia

> Política vigente D021: el gate y la evidencia priorizan ejecuciones reales locales gratuitas. SIMULATED es un complemento marcado que nunca sustituye resultados reales ni autoriza status/gates reales. No Sonar ni runner registrado en GitHub.

## Convenciones

HTTP JSON, fechas UTC ISO 8601, identificadores UUID, paginación por cursor, orden estable y versión de esquema. La tabla de rutas conceptuales de abajo aún contiene contratos pendientes; las rutas implementadas en este bloque se enumeran aparte. El prefijo del plugin es `/api/chaski`. Las APIs de Catalog y Scaffolder siguen siendo las de Backstage; no duplicarlas.

Origen de ejecución: `REAL_LOCAL`, `REAL_GITHUB`, `FIXTURE_TEST`. Los resultados incluyen este campo. FIXTURE_TEST es exclusivo de pruebas aisladas; no implementar providers cloud simulados. El estado NO_EJECUTADO no es origen sino ausencia de ejecución. Las referencias conceptuales a cloud no generan ejecuciones ni resultados de producto.

## Modelo mínimo

| Entidad | Campos esenciales y restricciones |
|---|---|
| managed_repository | id, entityRef, owner, name, remoteUrl, defaultBranch, origin; único owner/name |
| bootstrap_operation | idempotencyKey, requestHash, templateVersion, repoId, taskId, status, phase, lastError |
| domain_event | id, type, version, aggregateId, occurredAt, receivedAt, source, actorRef, correlationId, causationId, payload |
| outbox_delivery | eventId, handler, attempts, nextAttemptAt, leaseOwner, leaseUntil, lastError; único eventId/handler |
| job | id, type, runId, state, attempt, leaseToken, heartbeatAt, inputDigest, capabilities |
| pipeline_run | id, repoId, PR, headSha, baseSha, policyVersion, runKind, state, startedAt, completedAt, origin |
| gate_result | runId, scope, decision, reasons, policyDigest, subjectSha, artifactDigest, evaluatedAt |
| finding | id, runId, tool, toolVersion, ruleId, severity, originalSeverity, file, line, fingerprint, status |
| evidence_bundle | id, runId, sha256, manifestPath, sealedAt, artifactDigest, origin |
| runner_evidence | jobId (PK/FK), actorRef, repositoryId, sha, origin=REAL_LOCAL, outcome, decision, bundleId, manifestHash, zipHash, createdAt, purgedAt |
| runner_evidence_hold | jobId (PK/FK), reason; evita retención/purga hasta que se retire manualmente fuera de la API |
| deployment | id, entityRef, environment, desiredCommit, sourceSha, imageDigest, state, health, previousDeploymentId |
| approval | id, requestId, actorRef, decision, subjectDigest, policyDigest, expiresAt, createdAt |
| fix_attempt | id, runId, baseSha, branch, provider, model, diffStats, rationale, state, rerunId |
| incident | id, deploymentId, detectedAt, restoredAt, cause, rollbackId |
| campaign | id, selectorSnapshot, planDigest, actor, state, perRepositoryResults |
| audit_record | id, sequence, actor, action, objectRef, correlationId, outcome, timestamp, previousHash, recordHash |
| github_cursor | repoId, resource, cursor/etag, lastSeenIds, lastSuccessfulSyncAt |

Las identidades User/Group viven en Catalog y el proveedor OIDC; no inventar otra tabla de contraseñas. Migraciones incrementales con rollback documentado; backups antes de migración destructiva. Hash chain de auditoría usa serialización canónica, secuencia transaccional y bloqueo de escritura para impedir bifurcaciones por concurrencia. Hashes locales detectan cambios, no protegen de un administrador que reescriba todo y recalcule hashes.

## Sobre del evento

```json
{
  "id": "uuid",
  "type": "pr.synchronized",
  "schemaVersion": 1,
  "aggregateId": "repo-id:pr:12",
  "occurredAt": "2026-11-29T22:00:00Z",
  "receivedAt": "2026-11-29T22:00:05Z",
  "source": "github-poller",
  "origin": "REAL_GITHUB",
  "actorRef": "user:default/developer",
  "correlationId": "uuid",
  "causationId": "previous-event-id-or-null",
  "payload": {
    "repositoryId": "repo-id",
    "pullRequestNumber": 12,
    "headSha": "full-git-sha",
    "baseSha": "full-git-sha"
  }
}
```

El actor de un poller es una identidad de servicio; el payload conserva el autor GitHub como dato de origen cuando no existe un mapeo humano verificado. Nunca aceptar el actor ni roles de un body enviado por el navegador.

## Matriz de eventos

| Evento | Productor | Consumidor / efecto |
|---|---|---|
| `repo.bootstrap_requested` | Scaffolder/API | Orquestar creación y registro |
| `repo.bootstrapped` | Template | Asociar entidad/repo y habilitar polling |
| `pr.opened` | Poller / webhook | Encolar validación de SHA observado |
| `pr.synchronized` | Poller / webhook | Invalidar gate anterior y validar nuevo SHA |
| `gate.failed` | Guard | Guardar causa, notificar en portal y habilitar solicitud Fix |
| `gate.passed` | Guard | Habilitar flujo posterior para ese sujeto exacto |
| `fix.requested` | Usuario autorizado | Preparar contexto y generar propuesta |
| `fix.applied` | Fix | Registrar commit/PR aislado |
| `pipeline.retriggered` | Engine | Validar nuevo SHA; deduplicar con poller |
| `pr.merged` | Poller | Validar SHA resultante del merge y preparar release |
| `deploy.requested` | Usuario/Engine | Verificar gate y escribir desired state |
| `dev.deployed` | Deploy | Lanzar DAST contra instancia concreta |
| `dast.completed` | Guard | Habilitar/bloquear promoción de ese artefacto |
| `release.promoted` | Deploy | Registrar promoción ya realizada y confirmada |
| `health.degraded` | Sondas | Crear incidente y solicitar rollback según política |
| `rollback.completed` | Deploy | Cerrar recuperación cuando salud sea estable |

La matriz del informe agrupa algunos eventos; aquí se añaden eventos de cierre para que el contrato sea implementable. No usar `release.promoted` para solicitar una promoción antes de ejecutarla.

## Idempotencia y orden

- Peticiones mutantes llevan `Idempotency-Key`; repetir clave+cuerpo devuelve operación original, clave con otro hash devuelve 409.
- PR: deduplicar por repositorio, número, headSha y tipo. Reanálisis por Fix usa la misma identidad de run lógico que el evento del poller.
- Gate: resultado de SHA antiguo no puede sustituir el vigente. Actualizar con comparación de versión, no «último mensaje gana».
- Aprovisionamiento: si se creó repo pero falló Catalog, reanudar registro; no borrar el repo ni crear sufijos aleatorios.
- Reintentos iniciales: 3, backoff exponencial con jitter y máximo; después DLQ visible. GitHub rate limit respeta cabeceras y reprograma.
- Polling no asume eventos ordenados: consulta estado actual y reconcilia PR cerrados/merged y commits faltantes. Persistir cursor solo después de transacción aceptada.
- Trabajos cancelados o superseded pueden guardar evidencia histórica, pero no aprobar otro SHA.

## Estados

| Objeto | Estados mínimos |
|---|---|
| Job | QUEUED, RUNNING, SUCCEEDED, FAILED, ERROR, CANCELLED, TIMED_OUT |
| Run | QUEUED, RUNNING, PASSED, FAILED, ERROR, CANCELLED, SUPERSEDED |
| Gate | PENDING, PASS, FAIL, ERROR, NOT_APPLICABLE |
| Deployment | REQUESTED, WAITING_APPROVAL, RECONCILING, VERIFYING, HEALTHY, FAILED, ROLLING_BACK, ROLLED_BACK |
| Fix | REQUESTED, GENERATING, REJECTED_BY_GUARDRAILS, READY, APPLIED, REVALIDATING, VERIFIED, ESCALATED |
| Bootstrap | REQUESTED, GENERATING, PUBLISHING, REGISTERING, COMPLETED, PARTIAL, FAILED |

`NOT_APPLICABLE` exige justificación específica del arquetipo; no sustituye un scanner requerido. La salud es independiente del gate: un código aprobado puede fallar al arrancar.

## API propia mínima

| Método y ruta | Entrada/resultado | Permiso |
|---|---|---|
| GET `/capabilities` | Providers, versiones, disponibilidad, modo | read |
| GET `/repositories`, `/runs`, `/runs/:id`, `/runs/:id/findings` | Paginado; filtrar por entidad/SHA | read con alcance |
| POST `/runs` | repoId + headSha validado; 202 + operationId | run |
| POST `/runs/:id/cancel` | Cancelación acotada | dueño u operador |
| GET `/events`, `/jobs`, `/audit` | Trazabilidad y filtros | read; auditoría restringida |
| POST `/fixes` | runId + findingIds; 202 | fix.request |
| GET `/fixes/:id` | Diff redactado, explicación y reanálisis | read con alcance |
| POST `/deployments` | entityRef, digest, target; 202 | deploy.dev / promote |
| POST `/approvals/:id/decision` | approve/reject + comentario | approver; no solicitante |
| POST `/deployments/:id/rollback` | Objetivo anterior elegible | rollback |
| GET `/evidence/:id/manifest`, `/evidence/:id/download` | Metadatos/ZIP autorizado | evidence.read |
| POST `/operations/campaigns`, `/operations/rotations` | Plan acotado; ejecución separada | operations.manage |
| GET `/metrics` | Ventana, entorno, origen y muestra | read |
| POST `/runner/jobs/claim`, `/runner/jobs/:id/heartbeat`, `/runner/jobs/:id/result` | Protocolo de lease y resultado | identidad runner específica |

### Endpoints implementados H06.4/H07 en `chaski/h06-h07-real-evidence`

| Método/ruta | Comportamiento y alcance |
|---|---|
| POST `/runner/jobs/:id/quality-gate` | Evalúa solo jobs `pipeline.pr`/`pipeline.merge` terminados y publica `chaski/quality-gate` para el SHA del job; solo REAL_LOCAL. |
| GET `/evidence/runs` | Lista evidencia REAL_LOCAL no purgada con control de acceso por repositorio. |
| GET `/evidence/runs/:id/archive` | Verifica manifiesto/ZIP y devuelve ZIP; hashes en headers y caché deshabilitada. |
| POST `/evidence/runs/:id/recover` | Reintenta sellado idempotente de job terminado visible para usuario u operador. |
| POST `/evidence/runs/:id/hold` | Crea hold auditado; solo operador. |
| POST `/evidence/runs/:id/purge` | Purga explícita de evidencia REAL_LOCAL vencida y sin hold; solo operador. |
| GET `/evidence/retention?days=N` | Lista candidatos vencidos SIMULATED y REAL_LOCAL; no borra automáticamente. |

Estas rutas requieren identidad Backstage salvo el protocolo runner, que usa el token propio del runner.

### Avance implementado H07–H11 (2026-12-02)

| Método/ruta (prefijo `/api/chaski`) | Comportamiento y alcance |
|---|---|
| GET `/evidence/runs/:id/receipt` | Recibo REAL_LOCAL con manifiesto y hashes tras comprobar integridad y acceso; listado `/evidence/runs` devuelve `{items}`. |
| GET/POST `/delivery-demos` | Lista/crea entregas SIMULATED; creación con `sourceRunId` e `Idempotency-Key`, evidencia PASS íntegra y hold. |
| POST `/delivery-demos/:id/actions` | `action`, `revision` y `subjectDigest` para aprobación; control de concurrencia, permisos y transición. Nunca despliega. |
| POST `/fix/proposals` | Desarrollador/operador; `provider: fixture` SIMULATED u `ollama` local opcional, `context`; propuesta acotada sin aplicar. |
| POST `/operations/validate-manifests` | Operador; `{manifests}` JSON, validación estática local, no OPA ni aplicación. |
| POST `/operations/campaign-plans` | Operador; `{repositoryIds,image}` por digest e `Idempotency-Key`; snapshot persistente PLAN_ONLY, sin PR ni ejecución. |

Los endpoints proyectados `/deployments`, `/fix/pr` y `/operations/campaigns` no se
consideran implementados por estas rutas. Alcance y límites en
[bloqueos H07–H11](../bloqueante/RESUMEN_H07_H11.md).

Error uniforme: `code`, `message`, `correlationId`, `details` redactados. 400 esquema inválido; 401 sin identidad; 403 sin permiso; 404 inaccesible/inexistente según política; 409 precondición/cambio concurrente; 429 rate limit; 503 capacidad indisponible. Endpoint runner no autoriza por token de usuario común. Ningún endpoint acepta paths arbitrarios, kubecontexts libres o URLs DAST proporcionadas sin validación.

## Credenciales del runner y separación de capacidades

El protocolo claim/heartbeat/result es de servicio a servicio y no puede ejecutar mutaciones administrativas arbitrarias. Capacidades separadas `scan`, `build` y `deploy` en el registro del runner; el backend asigna solo jobs compatibles. El subprocess de tests/escáner no hereda credenciales del controlador host. Rechazar resultados cuyo leaseToken o attempt ya haya vencido, aunque su exit code diga éxito.
