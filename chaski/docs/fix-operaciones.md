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
La salida Ollama usa un esquema JSON que exige un diff no vacío y un ejemplo de formato;
los rechazos distinguen servicio/modelo no disponible, respuesta inválida y límites del
diff. Ante un diff rechazado por formato, ruta o seguridad, se permite un único reintento
local con instrucciones correctivas; el segundo diff pasa por los mismos guardrails y
se rechaza si sigue inválido. Los guardrails no se relajan para obtener una propuesta.

## Revisión de PR desde la portada

La portada prioriza una vista de revisión por ejecución real: título y enlace de GitHub,
rama y SHA, commits, archivos/diffs, resultado del gate y salida de los pasos fallidos.
La información del PR se recupera bajo autorización desde repositorios registrados y
accesibles por Chaski. ZIP y recibo REAL_LOCAL se descargan desde el mismo panel.

En un pipeline fallido se puede pedir una propuesta a Ollama local. Se envían el
contexto del PR, los diffs disponibles y la salida de los pasos fallidos; no se llama a
un proveedor cloud. La propuesta se presenta como diff para revisión. Solo al pulsar
«Confirmar y abrir PR borrador» se crea una rama basada en el SHA de la PR y un PR
borrador hacia la rama original de la PR. No modifica esa rama, no hace merge ni
autoriza despliegues; el nuevo SHA requiere su propio pipeline.

Se conservan los guardrails de H10: hasta 3 archivos y 50 líneas, solo `src/*.ts`;
no se editan tests, políticas ni CI. Por tanto, una falla que requiera modificar esos
archivos no se corrige automáticamente con este flujo. Ollama debe estar instalado y
habilitado en el backend como se indica arriba; si no está disponible, la interfaz
muestra el error específico y no sustituye la llamada con una simulación.

`POST /api/chaski/operations/validate-manifests`, solo operador, acepta `{manifests:[]}`
con 1–20 objetos Kubernetes JSON. Valida Pod/Deployment/Service, namespaces Chaski,
labels, imagen por digest, recursos, no root, filesystem read-only, capacidades,
escalamiento de privilegios y volúmenes; incluye init/ephemeral containers.
Es análisis estático ejecutado realmente en el backend (`chaski-static-v1`), no OPA,
Conftest ni admission. Tampoco garantiza que todos los campos Kubernetes sean válidos.

## Validación operativa S038 (2026-12-06)

- **H10 (`POST /api/chaski/fix/proposals`, `POST /api/chaski/fix/apply`):** probado en vivo con OIDC `developer`, `llama3.2:latest` local (`origin: REAL_LOCAL`, `applied: false`) y `fixture` (`origin: SIMULATED`). Los guardrails rechazan edición de tests/políticas con `400 REJECTED_BY_GUARDRAILS`. La aplicación acotada crea rama `chaski/fix/<id>` y PR borrador sin automerge (`PR #2` en `chaski-demo-cierre-ms`, reanalizado por el runner local), y el segundo intento sobre el mismo SHA escala con `409 FIX_ESCALATED`.
- **H11 (`POST /api/chaski/operations/campaign-plans/:id/execute`, `POST /api/chaski/operations/secrets/rotate`, OPA/Conftest):** campaña secuencial (`concurrency=1`, `autoMerge: false`) ejecutada sobre dos repositorios (`chaski-demo-cierre-ms` y `chaski-demo-items-free`, con replay idempotente y caso parcial T22); rotación local de credencial bajo `chaski/runtime/secrets/` (fuera de Git y fuera de `chaski/evidence/`) con validación v3 aceptada / v2 rechazada; Conftest 13/13 en `iac-policy-smoke.ps1` (código de salida 0).
- **Portal (`AssistancePanel.tsx`):** conectado a propuestas Ollama/fixture, aplicación en PR borrador, guardado/ejecución secuencial de campañas y rotación local de credenciales.
