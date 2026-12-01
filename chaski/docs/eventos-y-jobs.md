# Eventos y trabajos durables

H05 HECHO (S012). La base es PostgreSQL del plugin Chaski, sin broker ni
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
para calidad. Un resultado para un head que ya cambió o cerró queda SUPERSEDED
(estado del contrato, T06) y no actualiza la proyección del SHA actual.

Webhook alternativo local: POST `/api/chaski/github/webhook` acepta JSON crudo
con X-Hub-Signature-256 (HMAC-SHA256), X-GitHub-Event=pull_request y delivery ID.
`APP_CONFIG_chaski_github_webhookSecret` es un secreto backend de al menos 32
caracteres. Sin configuración devuelve 503; firma ausente/alterada, 401; ID
reutilizado con otros bytes, 409. Una entrega repetida devuelve 200 sin nuevo efecto.
Solo guarda digest y repo; solicita reconciliación del estado GitHub autorizado
sin confiar en orden/roles del payload y conserva el backoff por errores/rate limit.
No se configura webhook remoto, callback a localhost ni túnel.

## Jobs del runner (H06)

Además del job de contrato, cada `pr.opened`/`pr.synchronized` encola un job
`pipeline.pr` (y `pr.merged` un `pipeline.merge`) con capacidad `build`, uno por SHA.
El consumidor interno nunca los toma: los ejecuta el runner externo (ver
[runner.md](runner.md)). El poller guarda el id del repositorio de origen del PR;
si no coincide con el repositorio gestionado, el job queda `REJECTED`.

## Verificación real (S012)

PowerShell o Bash desde la raíz, con portal, PostgreSQL y Keycloak iniciados:

```text
node chaski/scripts/engine-pr-demo.mjs open   --name=chaski-demo-items-s010 --evidence=H04-s010
node chaski/scripts/engine-pr-demo.mjs status --name=chaski-demo-items-s010 --evidence=H04-s010
node chaski/scripts/engine-pr-demo.mjs push   --name=chaski-demo-items-s010 --evidence=H04-s010
node chaski/scripts/engine-pr-demo.mjs close  --name=chaski-demo-items-s010 --evidence=H04-s010
node chaski/scripts/engine-ui-smoke.mjs --name=chaski-demo-items-s010 --evidence=H04-s010
```

`engine-pr-demo` solo escribe la rama `chaski/engine-probe` y su PR borrador en una
demo pública autorizada (comprueba el marcador de operación); nunca fusiona y no hace
force-push. Recorrido real: PR #1 abierto → `pr.opened` y job `contract.pr` SUCCEEDED;
nuevo commit → `pr.synchronized` y un segundo job para el nuevo SHA; backend detenido,
PR cerrado en GitHub, backend reiniciado → un único `pr.closed` sin duplicar eventos
previos (3 eventos, 3 entregas DONE, 2 jobs). `engine-ui-smoke` comprueba en el portal
los eventos/jobs con correlationId, que la API no expone lease tokens, que el
developer no puede reintentar DLQ y que el viewer no ve eventos de repos ajenos.

Concurrencia en PostgreSQL real (`FOR UPDATE SKIP LOCKED`): `src/engine.pg.test.ts`
crea y elimina su propia base temporal. Se ejecuta solo con una URL de administración local:

```powershell
$env:CHASKI_TEST_PG_URL = "postgres://<usuario>:<contraseña>@127.0.0.1:5433/postgres"
node ../../.yarn/releases/yarn-4.13.0.cjs backstage-cli package test --ci --watchAll=false src/engine.pg.test.ts
```

(desde `plugins/chaski-backend`, con los valores de tu `.env` local). Resultado: 6
transacciones simultáneas sobre el mismo PR → 1 evento/1 entrega; 8 workers sobre 25
entregas y 25 jobs → cada uno reclamado una sola vez.

Límites: el merge real no se probó porque el PR demo no debe fusionarse (H04.3) y la
protección exige revisión humana; la reconciliación de merge está cubierta con fixtures.
403, 429 y error de red se distinguen con fixtures; el webhook HMAC se prueba con el
router real y SQL, sin configurar webhook remoto ni túneles. Reintento DLQ: permiso
de operador probado en pruebas; no se forzó un DLQ en el entorno real.
