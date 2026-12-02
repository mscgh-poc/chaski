# H01 · Arranque local reproducible y esqueleto Chaski

**Dependencias:** H00.  
**Contexto mínimo:** este archivo, `prompts/estado/ESTADO.md`, reglas de trabajo y las secciones pertinentes de 02_ARQUITECTURA.md · 03_ENTORNO_LOCAL.md.

## Objetivo y subtareas

Conseguir el primer portal Chaski real y un backend mínimo, persistiendo datos. Es una base técnica, todavía no un IDP completo.

### H01.1 · Infraestructura y scripts base

Crear Compose de PostgreSQL con volúmenes y healthchecks, configuración Chaski separada y `.env.example` sin secretos. Implementar `chaski:doctor`, `chaski:infra:up` y arranque que carga entorno explícitamente y selecciona workspaces correctos. No cargar todos los plugins externos de ejemplo. Respetar lockfile y packageManager detectados. Documentar instalación de dependencias, incluido cualquier bloqueo de red.

### H01.2 · Integrar plugins mínimos

Generar los paquetes Chaski usando convenciones del checkout. Añadir branding y ruta de inicio en el frontend; endpoint de capacidades y salud propio en backend. Esquema de configuración backend-only para secretos. Configurar migraciones iniciales y conexión DB del plugin. Evitar un segundo Express/FastAPI detrás del portal para duplicar Auth/Catalog.

### H01.3 · Verificar persistencia e inicio

Añadir semilla mínima idempotente de configuración no sensible. Reiniciar backend/PostgreSQL y verificar que persiste. Comprobar tipos/lint/build de los paquetes tocados, no toda la batería upstream por defecto. Documentar startup/shutdown real y capturar smoke test del portal. Invitado temporal solo lectura; no habilitar mutaciones con guest.

Entregables: Compose base, `.env.example`, config Chaski, plugins esqueleto, scripts y `chaski/docs/arranque-local.md`.

## Criterios de aceptación del hito

- Arranca desde la raíz con comandos documentados y muestra marca Chaski.
- API de salud y capacidades devuelve estado real, sin valores secretos.
- Reinicio conserva un registro real de Chaski.
- Los errores de DB ausente y variables requeridas son comprensibles.
- El perfil base no exige Azure, GitHub, Sonar ni LLM.

## Cierre de cada sesión

Continuar por unidades verificables mientras exista trabajo autorizado e independiente (AGENTS.md vigente). Guardar evidencia de la comprobación y actualizar estado, decisiones y bloqueos. Indicar el siguiente ID concreto. Si una aceptación depende de credenciales o hardware ausentes, marcarla pendiente; no fabricar un resultado ni completar otro hito para ocultar el bloqueo.
