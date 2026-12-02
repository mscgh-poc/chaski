# Chaski en Docker Desktop · PowerShell

La pila usa el proyecto existente `chaski-local`: PostgreSQL, Keycloak y Backstage.
El Compose raíz incluye `chaski/infra/compose.yaml`; ambos usan los mismos volúmenes.
Node 24.22.0 y Yarn se ejecutan dentro de la imagen Linux. No requiere Node en Windows.
El Dockerfile de producción `packages/backend/Dockerfile` se conserva para builds
de distribución; el perfil local usa `chaski/infra/Dockerfile.local` y el launcher
`dev.mjs` para frontend y backend con sus entornos separados.

Desde la raíz, con Docker Desktop Linux Engine y el `.env` existente:

```powershell
docker info --format '{{.OSType}}'
docker compose --env-file .env config --quiet
docker compose --env-file .env up -d --build
docker compose ps
docker compose logs --tail 60 backstage
Invoke-RestMethod http://localhost:7008/api/chaski/health
Start-Process http://localhost:3000
```

No sobreescribas `.env`. Se inyecta al arrancar; queda excluido del contexto de build,
al igual que `node_modules` de Windows, runtime y evidencias. Las dependencias nativas
se instalan para Linux con lockfile inmutable. Los puertos se publican en loopback:
3000 frontend, 7008 backend, 5433 PostgreSQL y 8080 Keycloak (valores de `.env`).
Detén primero un `chaski:dev` del host si ocupa 3000/7008.

El backend conecta a `postgres:5432`. Un puente TCP interno en el contenedor Backstage
permite resolver el issuer OIDC existente `localhost:8080` hacia `keycloak:8080` sin
cambiar el realm ni las URLs usadas por el navegador. No añade servicios Compose.
Los directorios `chaski/evidence` y `chaski/runtime` conservan sus datos en el host.
No se monta el socket Docker en Backstage.

Para detener y arrancar conservando datos:

```powershell
docker compose stop
docker compose start
```

No usar `down -v` ni borrar volúmenes. Si existe la pila antigua `chaski` en 7007,
sus volúmenes `chaski_postgres-data` son independientes y se conservan. La pila activa
usa `chaski-local_postgres-data` y `chaski-local_keycloak-data`; no migrar ni mezclar
esas bases automáticamente. Los contenedores antiguos pueden detenerse sin borrarlos.

Tras cambios de código, repetir `up -d --build backstage`. No se monta el checkout
completo sobre la imagen porque ocultaría dependencias Linux con archivos Windows.
H06.4/H07 solo se valida tras comprobar salud del backend, frontend y autenticación.

## Comprobación 2026-12-02

Build Linux completo con instalación inmutable; Node del contenedor `v24.22.0`.
PostgreSQL, Keycloak y Backstage saludables; backend 7008 y frontend 3000 HTTP 200.
Discovery OIDC desde Backstage HTTP 200. Se reinició Backstage sin recrear las bases.
Las pruebas dirigidas H06/H07 dentro del contenedor pasan: 3 suites, 15 pruebas.
Son pruebas de contratos/SQLite; no acreditan un scan ni un status GitHub real.
La pila antigua `chaski` quedó detenida, con contenedores y volumen conservados.
En esta comprobación inicial quedaron pendientes login interactivo y status real;
el login se validó posteriormente, como se registra abajo.

## Verificaciones por navegador dentro de Docker

Instalar Chromium solo en el contenedor de validación activo (se pierde al recrearlo):

```powershell
docker compose exec -T -u root -e PLAYWRIGHT_BROWSERS_PATH=/opt/chaski-browsers backstage node .yarn/releases/yarn-4.13.0.cjs playwright install --with-deps chromium
docker compose exec -T -e PLAYWRIGHT_BROWSERS_PATH=/opt/chaski-browsers backstage node chaski/scripts/local-state-smoke.mjs
docker compose exec -T -e PLAYWRIGHT_BROWSERS_PATH=/opt/chaski-browsers backstage node chaski/scripts/evidence-smoke.mjs
docker compose exec -T -e PLAYWRIGHT_BROWSERS_PATH=/opt/chaski-browsers backstage node chaski/scripts/delivery-smoke.mjs
```

Validación posterior 2026-12-02: login OIDC operador real y consultas autorizadas OK;
smoke H07 SIMULATED completo OK, incluidos hashes conservados, descarga UI, alteración
rechazada y permisos. La base local contiene dos demos y un contrato terminado, pero
ningún pipeline real. El runner no está habilitado ni tiene token configurado en esta
instalación; H06.4 real permanece pendiente. No confundir estos resultados con scans.

H08–H11: el smoke de entregas también pasó con login operator/approver/viewer,
migraciones PostgreSQL, UI, idempotencia, aprobación distinta y permisos negativos.
Necesita un escenario SIMULATED PASS y dos repositorios gestionados; crea registros
de demo y un plan de campaña, sin publicar PR ni desplegar. Resultados locales en
`chaski/evidence/dev-sessions/H07-H11/`.

Al cerrar este bloque se reconstruyó la imagen y recreó únicamente Backstage:
los tres servicios siguen saludables, frontend/backend devuelven 200 y las 13
pruebas backend de delivery/assistance/runner pasan también en la imagen final.
