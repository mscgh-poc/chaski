# Diagnóstico inicial del checkout

**Fecha:** 2026-11-29  
**Hito:** H00 HECHO; siguiente H01.1  
**Ruta observada:** `C:\Users\USUARIO\Desktop\LAMAR\chaski`

## Hechos observados

- El directorio contiene el monorepo de Backstage con `packages/app`, `packages/backend`, `plugins/`, `examples/`, `yarn.lock`, `.yarnrc.yml` y `prompts/`. El usuario confirma que es la primera versión local y que aún no se ha subido a un repositorio GitHub.
- No hay `.git` local. Las consultas Git devolvieron código 128. No existen commit, rama ni remotes que deban registrarse en este punto; el estado inicial no está versionado. No se ejecutó `git init` ni se creó una rama. Esto no bloquea el diagnóstico ni H01.
- `backstage.json` declara versión `1.57.0`.
- Gestor: Yarn 4.13.0, definido por `packageManager` y `.yarn/releases/yarn-4.13.0.cjs`; `nodeLinker: node-modules`. Lockfile Yarn v8.
- Node instalado: `v22.17.0`; `package.json` raíz exige `^24.15.0 || ^26.13.0`. Node no satisface el requisito.
- No se encontró `node_modules` ni `packages/app/node_modules`; no se intentó instalar dependencias.
- Frontend: `packages/app/src/App.tsx` usa `createApp` de `@backstage/frontend-defaults` y `@backstage/plugin-catalog/alpha`; es el sistema frontend nuevo. Actualmente registra Catalog y módulos propios de home/nav. Scaffolder, Auth, TechDocs y otras dependencias aparecen en `packages/app/package.json`, pero no todas están habilitadas en `features`.
- Backend: `packages/backend/src/index.ts` usa `createBackend` y módulos del sistema backend nuevo. Registra app, proxy, Scaffolder/GitHub, TechDocs, Auth guest, Catalog, Permissions con política allow-all, Search/Postgres, Kubernetes, notificaciones y MCP Actions.
- Workspaces raíz: `packages/*` y `plugins/*`; scripts raíz incluyen `start`, `build:backend`, `build:all`, `test`, `lint`, `prettier:check` y `new`. Paquetes observados: `app`, `backend`; no hay plugin/package Chaski todavía.
- `docker-compose.yml` define PostgreSQL 16 y una imagen Backstage construida localmente. `app-config.yaml` usa SQLite en memoria en modo desarrollo, declara `GITHUB_TOKEN` en la integración y carga entidades/plantilla locales de `examples/`. La configuración production/docker usa PostgreSQL y guest; es configuración de scaffold, no autorización válida para Chaski.

## Equipo y servicios

- Windows x64, 20 procesadores lógicos, 34,188,054,528 bytes RAM (~31.8 GiB).
- Disco C: 999,101,034,496 bytes totales, 176,425,664,512 bytes libres (~164.5 GiB).
- Docker `28.3.2`, daemon responde como `linux x86_64`; Compose `v2.39.1-desktop.1`.
- WSL informa como distribución predeterminada `docker-desktop`, versión 2; no se detectó distribución Linux de trabajo.
- `kubectl` `v1.32.2` disponible. `kind` y `helm` no disponibles; Yarn global no disponible, pero se ejecuta el release fijado mediante Node. `corepack` no es necesario.
- Puertos en escucha: 5432, 7007 y 11434. No se detuvo proceso alguno. No había listener detectado en 3000, 8080, 9000, 7071, 8088, 10000–10002.
- Se comprobó únicamente presencia de nombres de variables relevantes: no hay `GITHUB_TOKEN`, `GITHUB_OWNER`, `CHASKI_*`, `POSTGRES_*` ni `DOCKER_*` definidas en el proceso. No se leyeron ni imprimieron valores secretos. GitHub se configura en H04, no es requisito de H00/H01.

## Integración propuesta

Mantener `packages/app` y `packages/backend`. Integrar Chaski mediante `plugins/chaski*`, `packages/chaski*` y `chaski/`, registrándolo explícitamente en los puntos existentes. H01 debe seleccionar una capa de configuración local Chaski que no exija GitHub en el perfil base ni habilite mutaciones con la política allow-all. Usar PostgreSQL local y evitar que ejemplos externos impidan el arranque.

Comando previsto después de resolver prerrequisitos e implementar el perfil: `node .yarn/releases/yarn-4.13.0.cjs start --config app-config.yaml --config app-config.chaski.yaml`. Este comando es la propuesta de inicio; el runtime no se ejecutó porque Node es incompatible con `engines` y faltan dependencias. H01 verificará la forma exacta aceptada por el CLI.

## Diseño de `chaski:doctor` para H01

Implementarlo como consulta de solo lectura desde `chaski/scripts/doctor.*` y comando de raíz `chaski:doctor`. Debe mostrar versión requerida/observada de Node y Yarn, presencia de dependencias, Docker/Compose, puertos relevantes, presencia (nunca valor) de variables opcionales, archivos de configuración y disponibilidad de `kubectl`, `kind` y Helm. Separar requisitos del perfil `base` de checks opcionales; filas con `OK`, `FALTA` u `OPCIONAL` y una acción concreta. Salida no cero solo cuando falte un requisito del perfil solicitado. No instalar, borrar, iniciar servicios ni revelar secretos. H01 añadirá pruebas del doctor.

## Comandos y resultados reproducibles

| Comando | Resultado |
|---|---|
| `node --version` | `v22.17.0`, código 0; fuera de engines |
| `node .yarn/releases/yarn-4.13.0.cjs --version` | `4.13.0`, código 0 |
| `docker --version` | `Docker version 28.3.2, build 578ccf6`, código 0 |
| `docker compose version` | `Docker Compose version v2.39.1-desktop.1`, código 0 |
| `docker info --format '{{.OSType}} {{.Architecture}}'` | `linux x86_64`, código 0 |
| `kubectl version --client=true` | `v1.32.2`, código 0 |
| `wsl --status` | default `docker-desktop`, WSL 2, código 0 |
| `git status --short --branch`, `git rev-parse --show-toplevel`, `git log -1 --oneline` | código 128: no existe `.git`; esperado para este primer snapshot local |
| `yarn --version` | comando no encontrado; el release fijado sí funciona mediante Node |
| Consulta de listeners | 5432, 7007 y 11434 ocupados; Docker disponible |

Las consultas se realizaron desde PowerShell. No se ejecutó build, test, inicio de Backstage, instalación ni llamada a GitHub. El usuario aclaró que el repo aún no está publicado; no es necesario pedir salida de commits para H01.

## Cierre H00

- H00.1 HECHO: estructura y archivos inspeccionados; no hay historial Git porque es una primera versión local.
- H00.2 HECHO: equipo, runtime, herramientas y puertos registrados.
- H00.3 HECHO: mapa frontend/backend, estrategia de configuración, comando previsto y diseño del doctor definidos. Arranque real se validará en H01 con prerequisitos adecuados.
- H00 HECHO; siguiente subtarea H01.1. No se implementó lógica de producto durante el diagnóstico.

**Continuidad actualizada:** H01.1 se completó en S002; la siguiente subtarea es H01.2 según `prompts/estado/ESTADO.md`.
