# Pruebas, validación y evidencias

## Estrategia proporcional

- Unitarias para decisiones: políticas, transiciones, deduplicación, métricas, guardrails y normalizadores.
- Integración con PostgreSQL real para transacciones, leases, outbox, migraciones e idempotencia.
- Adaptadores GitHub con fixtures de respuestas para errores y rate limits; además una validación real en repositorio demo autorizado.
- Herramientas reales contra un servicio de referencia. Mockear Semgrep no acredita SAST implementado.
- E2E con Playwright sobre flujos críticos del portal y roles; no snapshots de cada componente upstream.
- Escenarios deliberadamente vulnerables solo en `chaski/fixtures`/repos demo; no introducir vulnerabilidades en Backstage para una demostración.

## Matriz mínima de pruebas

| ID | Escenario | Resultado exigido | Hito |
|---|---|---|---|
| T01 | Arranque limpio + reinicio | Portal y datos persisten | H01 |
| T02 | Viewer invoca operación mutante directamente | 403 y auditoría sin secreto | H02 |
| T03 | Nombre inválido, owner fuera de allowlist | Rechazo antes de crear recurso | H03–04 |
| T04 | Repetir bootstrap tras fallo de Catalog | Mismo repo, registro recuperado | H04 |
| T05 | Evento duplicado y reinicio entre recepción/consumo | Un efecto, evento conservado | H05 |
| T06 | PR cambia SHA mientras termina run viejo | Viejo SUPERSEDED; nuevo no hereda PASS | H05–06 |
| T07 | Servicio sano con pruebas reales | Gate PASS y reportes presentes | H06 |
| T08 | Test roto / cobertura menor a 80% | FAIL con causa correcta | H06 |
| T09 | Hallazgo SAST / SCA / secreto sintético | FAIL en control correspondiente | H06 |
| T10 | Scanner ausente, timeout o JSON corrupto | ERROR; nunca PASS | H06 |
| T11 | Editar un byte del bundle | Verificador detecta inconsistencia | H07 |
| T12 | Descargar evidencia ajena sin permiso | 403/404 sin fuga de ruta | H07 |
| T13 | Solicitar deploy sin gate o con SHA/digest distinto | Rechazo 409/403 antes del efecto | H08 |
| T14 | Cambiar estado del clúster respecto de Git | Drift detectado y reconciliado | H08 |
| T15 | API local insegura frente a ZAP | DAST bloquea QA | H09 |
| T16 | Autoaprobación o aprobación caducada | Denegada | H09 |
| T17 | Workload pierde salud; existe versión estable | Rollback y recuperación comprobados | H09 |
| T18 | Workload pierde salud sin versión estable | Incidente escalado; sin bucle | H09 |
| T19 | Fix de error acotado | Diff ≤50 líneas, reanálisis, PR pendiente humano | H10 |
| T20 | Fix intenta tocar CI/política o desactivar tests | REJECTED_BY_GUARDRAILS | H10 |
| T21 | Modelo falla / segundo análisis falla | ESCALATED sin reintentos infinitos | H10 |
| T22 | Campaña con un repo fallido | Resultado parcial visible, demás trazables | H11 |
| T23 | Credencial local rotada | Nueva funciona, anterior deja de funcionar | H11 |
| T24 | Manifiesto privileged | Conftest bloquea | H11 |
| T25 | Function HTTP/cola real y contrato incompatible | Function responde; APIOps bloquea breaking change | H12 |
| T26 | Métricas sin muestras, duplicados y fixtures | Sin inventar 0 ni mezclar orígenes | H13 |
| T27 | Restablecer y reproducir demo en entorno limpio | Guía suficiente y limitaciones declaradas | H14 |

## Evidencia de cada escenario

ID, precondiciones, actor, origen REAL/FIXTURE, commit, versiones, comando exacto sin secretos, inicio/fin, exit code, expected/actual y rutas relativas de artefactos. Captura de UI complementaria cuando aporta valor. Una prueba unitaria de un adapter no reemplaza la evidencia de integración real.

Formato sugerido del bundle de H07:

| Archivo dentro del ZIP | Contenido |
|---|---|
| `manifest.json` | Esquema, run, sujetos, archivos, tamaños, hashes, herramientas y políticas |
| `summary.md` | Resultado legible, alcance y límites |
| `gate.json` | Decisión y razones determinísticas |
| `tests/junit.xml` | Casos reales con duración y resultado |
| `coverage/` | LCOV/Cobertura compatible y resumen |
| `security/*.sarif` | SARIF nativo o conversión validada con provenance |
| `security/raw/` | JSON nativos para no perder semántica |
| `sbom/cyclonedx.json` | SBOM del artefacto cuando aplique |
| `deploy/` | Digest, manifests redactados, desired/observed commit y salud |
| `audit/records.json` | Eventos pertinentes con hashes |
| `logs/` | Logs redactados y limitados |

Si la herramienta no exporta SARIF, conservar formato nativo y convertir solo si hay conversor validado; no renombrar un JSON a `.sarif`. Campos no aplicables se explican en manifest. No añadir Secrets, `.env`, kubeconfig, dumps DB ni payloads confidenciales.

## Umbrales y rendimiento

Cobertura del servicio y reglas críticas de Chaski se reportan por separado. Para código nuevo de decisiones de Chaski, objetivo ≥80% líneas/branches y pruebas de casos negativos; no exigir esa cobertura a todo el framework upstream.

Medir bootstrap, latencia de polling, duración de pipeline, tiempo DAST, recuperación y consumo de recursos. Registrar repeticiones y dispersión; no extrapolar una sola demo a productividad empresarial. No incluir porcentajes inventados en el informe final.

## Evidencias posteriores al pipeline

El bundle de un run se sella al terminarlo. DAST, despliegue, aprobación y rollback posteriores generan bundles adicionales vinculados al mismo SHA/digest y al bundle previo; no modifican un ZIP sellado. El paquete final de una release consolida referencias y copias verificadas de esos bundles con un manifest nuevo. El hash del paquete se guarda fuera de él, evitando referencias circulares.
