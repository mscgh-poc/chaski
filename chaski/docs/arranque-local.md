# Arranque local de Chaski

Este perfil ejecuta PostgreSQL 16 en Docker, limitado a `127.0.0.1`; la aplicación y el backend se ejecutan desde los workspaces Backstage `app` y `backend`. No levanta Azure, GitHub, SonarQube ni Ollama. El perfil usa el catálogo vacío de Chaski y no necesita un token GitHub.

## Requisitos

- Node.js que satisfaga el campo `engines.node` del `package.json` raíz (`^24.15.0 || ^26.13.0` en esta versión).
- Docker Desktop activo con contenedores Linux y Docker Compose v2.
- Conexión a Internet la primera vez para instalar las dependencias Yarn y descargar `postgres:16-alpine`.
- Los puertos configurados en `.env` libres en `127.0.0.1`. El ejemplo usa frontend `3000`, backend `7008` y PostgreSQL `5433` para evitar los listeners encontrados en `7007` y `5432` durante H00.

## PowerShell · Windows

Ejecuta desde la raíz del repositorio:

```powershell
node chaski/scripts/doctor.mjs
```

El doctor directo funciona antes de instalar dependencias. Si informa que el Node actual no cumple `engines`, cambia a una versión compatible antes de instalar.

```powershell
Copy-Item .env.example .env
notepad .env
```

Reemplaza `POSTGRES_PASSWORD` por una contraseña local antes de continuar. No la compartas ni la guardes en Git.

```powershell
node .yarn/releases/yarn-4.13.0.cjs install --immutable
node .yarn/releases/yarn-4.13.0.cjs run chaski:infra:up
node .yarn/releases/yarn-4.13.0.cjs run chaski:doctor
node .yarn/releases/yarn-4.13.0.cjs run chaski:dev
```

Abre <http://localhost:3000>. La portada consulta el estado real de Chaski y el catálogo queda en <http://localhost:3000/catalog>. `chaski:dev` inicia los workspaces `backend` y `app` por separado, pasando sus archivos de configuración explícitos. Las variables con credenciales PostgreSQL/GitHub se excluyen del entorno del proceso frontend. En otra terminal ejecuta `node .yarn/releases/yarn-4.13.0.cjs run chaski:smoke` para revisar portada, APIs, entidades/relaciones, ausencia de secretos y denegación guest. `node .yarn/releases/yarn-4.13.0.cjs run chaski:techdocs:build` fuerza la generación local inicial y comprueba que el publicador sirva el documento. Pulsa `Ctrl+C` para detener ambos procesos.

Durante H01, el proveedor guest sirve solo para el perfil local. La política de permisos deniega las operaciones mutables y Scaffolder no se registra en el backend. H02 reemplazará esa política temporal con roles locales; no expongas este perfil fuera de loopback.

Si `doctor` informa que un puerto está ocupado, cambia `CHASKI_FRONTEND_PORT`, `CHASKI_BACKEND_PORT` o `POSTGRES_PORT` en `.env`, vuelve a ejecutar el doctor y continúa. Los scripts no detienen los procesos que ya usan esos puertos.

## Bash · WSL2

Ejecuta desde la raíz del repositorio en WSL2, con Docker Desktop integrado:

```bash
node chaski/scripts/doctor.mjs
cp .env.example .env
${EDITOR:-nano} .env
node .yarn/releases/yarn-4.13.0.cjs install --immutable
node .yarn/releases/yarn-4.13.0.cjs run chaski:infra:up
node .yarn/releases/yarn-4.13.0.cjs run chaski:doctor
node .yarn/releases/yarn-4.13.0.cjs run chaski:dev
```

Sustituye la contraseña de ejemplo antes de iniciar PostgreSQL. Si Yarn no puede descargar paquetes, verifica conexión al registry y repite `install --immutable`; no borres ni regeneres `yarn.lock`.

## Detener y conservar los datos

Detén `chaski:dev` con `Ctrl+C`. Para detener solo PostgreSQL y conservar el volumen:

```powershell
docker compose --project-name chaski-local --env-file .env --file chaski/infra/compose.yaml stop
```

En Bash/WSL2 usa el mismo comando. La base queda en el volumen Compose `chaski-local_postgres-data`. No uses `down -v` ni limpiezas globales para detener el perfil.

## Qué comprueba el doctor

`chaski:doctor` no instala ni inicia servicios. Comprueba Node/Yarn, dependencias, Docker/Compose, configuración, variables requeridas (sin mostrar valores) y puertos. Reconoce el PostgreSQL saludable del proyecto como puerto ocupado de forma esperada. Devuelve código distinto de cero si falta un requisito del perfil. `--profile=infra` limita la revisión al perfil PostgreSQL. `kind` y Helm se informan como opcionales hasta H08.

Si falta `.env`, copia `.env.example`; el marcador de contraseña del ejemplo se rechaza para iniciar infraestructura. El perfil de H01 conserva autenticación guest del scaffold y aún no es adecuado para exposición fuera de loopback; H01.2/H02/H01.3 completan API, roles y semilla.
