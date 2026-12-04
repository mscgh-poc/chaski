# Validación extremo a extremo H06.4 / H07

S026 verificó pending → success y el gate obligatorio en la demo v2. El operador comprobó el hold de la evidencia real de un candidato de release. La vinculación con releases publicados depende del despliegue real.

## Actualización del 4 de diciembre de 2026

Verificación S025: servicios, migraciones, login y status por SHA comprobados. Los cuatro ZIP REAL_LOCAL y sus recibos persistieron tras reiniciar Backstage.

**Actualización 2026-12-02: bloqueo de servicios RESUELTO.** Docker Linux responde;
PostgreSQL, Keycloak y Backstage saludables. Frontend/backend HTTP 200 y discovery
OIDC interno HTTP 200; pruebas H06/H07 15/15 dentro del contenedor. La guía vigente
es [docker-local.md](../chaski/docs/docker-local.md). No se requiere reinstalar Node
en Windows. Lo que sigue es el registro histórico del bloqueo original; no son pasos
pendientes del usuario. Login completo y status GitHub real aún requieren validación.

**Alcance del bloqueo:** validación con servicios locales; no impide seguir implementando ni ejecutar pruebas unitarias.

## Qué se observó

- El pipe de Docker Desktop (`dockerDesktopLinuxEngine`) no existe: Docker Desktop está apagado o no disponible.
- No hay servicios escuchando en PostgreSQL `5433` ni backend `7008`.
- Sin esos servicios no puedo aplicar la nueva migración `runner_evidence`, reiniciar el backend con ella, sellar/descargar un job real, ni observar statuses reales en GitHub.
- El token no se solicitó ni se leyó desde `.env`; no hace falta compartirlo.

## Qué falta que hagas

1. Inicia Docker Desktop con el engine Linux.
2. Desde el repo, inicia los servicios locales con el comando habitual `chaski:dev` y espera a que PostgreSQL, Keycloak y backend respondan.
3. Comprueba que el runner local está configurado y disponible, sin registrarlo en GitHub.
4. Avísame: **“servicios locales arriba”**. No pegues el token ni el contenido de `.env`.

## Qué continuaré después

- Verificar que el backend aplicó la migración `20261208000000_real_evidence`.
- Ejecutar el pipeline real local en un PR permitido y comprobar resultado PASS/FAIL asociado al SHA exacto en `chaski/quality-gate`.
- Comprobar descarga del ZIP `REAL_LOCAL`, hashes, auditoría y acceso autorizado después de reinicio.
- Registrar el resultado en `prompts/estado/SESIONES.md` y actualizar los estados H06/H07.

## Alternativa si no puedes iniciar Docker

Confírmalo y sigo con validaciones independientes (casos de permisos, recuperación idempotente, pruebas de backend/frontend y contrato de la API). H06.4 extremo a extremo y la recuperación H07 permanecerán pendientes; no los marcaré como HECHO.
