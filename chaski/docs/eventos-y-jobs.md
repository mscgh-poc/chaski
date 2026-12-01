# Eventos y trabajos durables

H05 en implementación. La base será PostgreSQL del plugin Chaski, sin broker ni
servicios de pago. Solo repositorios publicados y registrados por Chaski entrarán
al poller. La primera ejecución establecerá una línea base y procesará PR abiertos;
no volverá a ejecutar todos los merges históricos.

Comprobación real ejecutada: `node chaski/scripts/engine-smoke.mjs` (portal e
identidad iniciados). Confirma PR detectado, contrato SUCCEEDED, protección en
portal y aislamiento del viewer. Guarda evidencia en H05-real/engine.json.
Las pruebas unitarias comprueban además fallo transaccional, reconexión, leases
vencidos, respuestas tardías, cambio de SHA, DLQ, paginación/ETag, errores GitHub
y firma HMAC. Aún falta cerrar la comprobación real de actualización de PR,
reinicio con trabajo pendiente y webhook a través del servidor Backstage.

Los jobs iniciales comprobarán el contrato del evento; no son scans ni resultados
de calidad. La interfaz distinguirá estos trabajos de las verificaciones H06.
El estado y la evidencia se actualizan a medida que se conectan rutas y workers reales.

Implementado: migración de eventos/outbox/jobs/intentos/reintentos/cursor/PR,
poller cada 45 segundos y consumidor de contratos cada 5 segundos mediante el
scheduler Backstage. Cada repo procesa hasta 20 páginas de 100 PR por ciclo; si
supera el límite registra PAGINATION_LIMIT sin avanzar cursor. ETag, high-water
de updated_at, backoff y rate limit persisten en PostgreSQL. Se reconcilian PR
cerrados/merged actualizados; no se recorre la organización ni se crean webhooks
remotos. Baseline omite efectos de PR cerrados históricos y procesa abiertos.

Los leases duran 30 segundos, se renuevan con heartbeat y usan un token nuevo por
intento. Respuestas con lease vencido se rechazan. Tres intentos con backoff y
jitter llevan una entrega a DLQ. El operador puede reintentar conservando historial
mediante POST `/api/chaski/engine/deliveries/<id>/retry`. GET `/api/chaski/engine`
devuelve los últimos 30 eventos/jobs accesibles y estado de sincronización, sin
tokens de lease. La portada muestra esa actividad y permite reintento autorizado.

Un job de contrato solo comprueba vigencia del PR/SHA y registra NOT_EVALUATED
para calidad. Un resultado antiguo no actualiza la proyección del SHA actual.

Webhook alternativo local: POST `/api/chaski/github/webhook` acepta JSON crudo
con X-Hub-Signature-256 (HMAC-SHA256), X-GitHub-Event=pull_request y delivery ID.
`APP_CONFIG_chaski_github_webhookSecret` es un secreto backend de al menos 32
caracteres. Sin configuración devuelve 503; firma ausente/alterada, 401; ID
reutilizado con otros bytes, 409. Una entrega repetida devuelve 200 sin nuevo efecto.
Solo guarda digest y repo; solicita reconciliación del estado GitHub autorizado
sin confiar en orden/roles del payload y conserva el backoff por errores/rate limit.
No se configura webhook remoto, callback a localhost ni túnel.
