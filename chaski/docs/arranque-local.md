# Arranque local de Chaski

**Ruta recomendada sin Node en Windows:** [Docker Desktop y Compose](docker-local.md).
Los comandos Node de este documento corresponden al modo alternativo con procesos en el host.

Este perfil ejecuta PostgreSQL 16 en Docker, limitado a `127.0.0.1`; la aplicación y el backend se ejecutan desde los workspaces Backstage `app` y `backend`. No levanta Azure, GitHub, SonarQube ni Ollama. El catálogo y la identidad local se activan por separado cuando se necesitan.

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
node .yarn/releases/yarn-4.13.0.cjs run chaski:identity:up
node .yarn/releases/yarn-4.13.0.cjs run chaski:doctor
node .yarn/releases/yarn-4.13.0.cjs run chaski:dev
```

`chaski:identity:up` descarga la imagen fijada de Keycloak la primera vez, importa el realm local y genera en `.env` el administrador, las cuatro contraseñas demo, la sesión Backstage y el secreto del cliente OIDC. No muestra ni guarda esos valores en el repositorio, evidencia o frontend. Keycloak queda limitado a <http://localhost:8080>; el volumen `chaski-local_keycloak-data` conserva su estado. Ejecutar el comando de nuevo es idempotente y vuelve a aplicar las credenciales locales.

Abre <http://localhost:3000>. La portada consulta el estado real de Chaski y el catálogo queda en <http://localhost:3000/catalog>. `chaski:dev` inicia los workspaces `backend` y `app` por separado, pasando sus archivos de configuración explícitos. Las variables con credenciales PostgreSQL/GitHub se excluyen del entorno del proceso frontend. En otra terminal ejecuta `node .yarn/releases/yarn-4.13.0.cjs run chaski:smoke` para revisar portada, APIs, entidades/relaciones, ausencia de secretos y denegación guest. `node .yarn/releases/yarn-4.13.0.cjs run chaski:techdocs:build` fuerza la generación local inicial y comprueba que el publicador sirva el documento. Pulsa `Ctrl+C` para detener ambos procesos.

El perfil actual usa OIDC y RBAC: guest está deshabilitado. Scaffolder genera servicios locales para developer/operator y valida el grupo propietario en servidor. Consulta [identidad y plantillas](identidad-y-plantillas.md) para roles, pruebas y flujo de creación. No expongas este perfil fuera de loopback.

Si `doctor` informa que un puerto está ocupado, cambia `CHASKI_FRONTEND_PORT`, `CHASKI_BACKEND_PORT` o `POSTGRES_PORT` en `.env`, vuelve a ejecutar el doctor y continúa. Los scripts no detienen los procesos que ya usan esos puertos.

## CMD · Windows launcher

Con Docker Desktop activo, `.env` configurado y dependencias ya instaladas, ejecuta `iniciar-chaski.bat` desde la raíz del repositorio. El launcher determina la raíz desde la ubicación del propio archivo, por lo que puede iniciarse desde cualquier directorio siempre que permanezca junto a `.env` y a la carpeta `chaski`.

## Bash · WSL2

Ejecuta desde la raíz del repositorio en WSL2, con Docker Desktop integrado:

```bash
node chaski/scripts/doctor.mjs
cp .env.example .env
${EDITOR:-nano} .env
node .yarn/releases/yarn-4.13.0.cjs install --immutable
node .yarn/releases/yarn-4.13.0.cjs run chaski:infra:up
node .yarn/releases/yarn-4.13.0.cjs run chaski:identity:up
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

Si falta `.env`, copia `.env.example`; el marcador de contraseña del ejemplo se rechaza para iniciar infraestructura. Ejecuta `chaski:identity:up` antes del portal para preparar OIDC. No sobrescribas un `.env` existente con la plantilla.

## Problemas comprobados en otro equipo (S012, Windows 11)

- **Docker Desktop 4.49 se cierra al iniciar** con `remove ...\Docker\run\dockerInference: The file cannot be accessed by the system`
  (o lo mismo con `docker-secrets-engine\engine.sock`). Son sockets AF_UNIX huérfanos que Windows no deja borrar.
  Cierra Docker Desktop y renombra la carpeta afectada (no borra datos ni volúmenes); Docker la recrea:

  ```powershell
  Rename-Item "$env:LOCALAPPDATA\Docker\run" "run.stale-$(Get-Date -Format yyyyMMddHHmm)"
  ```

  Repite con `$env:LOCALAPPDATA\docker-secrets-engine` si el error lo menciona. Cada arranque fallido puede dejar otro socket.
- **`better-sqlite3` no compila** (YN0009) sin herramientas C++: el binario oficial existe, pero `prebuild-install` puede fallar
  con `http 618`. Descarga el asset `better-sqlite3-v<versión>-node-v137-win32-x64.tar.gz` del release oficial de
  WiseLibs a `%APPDATA%\npm-cache\_prebuilds\` (con el prefijo que muestra `prebuild-install --verbose`) y ejecuta
  `prebuild-install` dentro de `node_modules/better-sqlite3`. `cpu-features` (YN0009) es opcional y no afecta al portal.
- **`El secreto OIDC local no coincide con Keycloak`**: el `.env` viene de otro equipo con otro volumen Keycloak.
  Quita solo la línea `AUTH_OIDC_CLIENT_SECRET` de `.env` y ejecuta `chaski:identity:up`, que escribe el del Keycloak local.
- La carpeta `chaski/evidence/` está ignorada: las evidencias de otra máquina no viajan con Git. Los scripts de demo
  GitHub aceptan `--name=chaski-demo-x --key=clave --evidence=Carpeta` para operar una demo propia.
