# H05 · Motor durable de eventos y detección de PR

**Dependencias:** H04 (adapter); H01–02.  
**Contexto mínimo:** este archivo, `prompts/estado/ESTADO.md`, reglas de trabajo y las secciones pertinentes de 04_CONTRATOS_Y_DATOS.md · 02_ARQUITECTURA.md.

## Objetivo y subtareas

Conectar cambios del SCM con trabajos del dominio, sobreviviendo reinicios y duplicados.

### H05.1 · Outbox y handlers

Crear migraciones y contratos de eventos, outbox, jobs, leases y DLQ. Escribir evento/outbox en una transacción. Consumidor con heartbeat, intentos acotados y deduplicación por handler. Probar fallo entre aceptación y consumo, lease vencido y resultado tardío. Exponer estado operativo de cola, sin añadir un broker adicional.

### H05.2 · Poller GitHub

Consultar solo repos registrados, con paginación, cursor persistente, ETag si el endpoint soporta, backoff y rate limit. Detectar apertura, cambio de SHA y merge incluso tras reinicio. Normalizar como eventos del contrato y conservar referencia externa. Estado inicial debe establecer una línea base y procesar PR abiertos según política, sin reejecutar toda la historia de merges.

### H05.3 · Trazabilidad y entrada alternativa

Pantalla de eventos/jobs con correlationId y estado. Encolar un job de verificación de contrato que todavía no se presenta como scan real. Implementar pruebas de webhook HMAC sobre body crudo como alternativa local; evento sin firma o repetido se rechaza/deduplica. No configurar callback GitHub a localhost ni abrir túneles. Un reintento desde DLQ requiere permiso y mantiene historial.

Entregables: migraciones, poller, outbox, handlers, pruebas de concurrencia y vista de ejecución.

## Criterios de aceptación del hito

- Abrir/actualizar un PR demo provoca un evento y un job lógico por SHA.
- Duplicados y reinicios no duplican el efecto; no se promete exactly-once.
- PR cerrado/merge se reconcilia tras caída temporal.
- 403, 429 y error de red se distinguen de «sin eventos».
- T05–06 pasan; las ejecuciones antiguas no sobreescriben el head vigente.

## Cierre de cada sesión

Continuar por unidades verificables mientras exista trabajo autorizado e independiente (AGENTS.md vigente). Guardar evidencia de la comprobación y actualizar estado, decisiones y bloqueos. Indicar el siguiente ID concreto. Si una aceptación depende de credenciales o hardware ausentes, marcarla pendiente; no fabricar un resultado ni completar otro hito para ocultar el bloqueo.
