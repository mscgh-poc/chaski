# Identidad y generación local

H02 usa cuatro usuarios de Keycloak: `developer`, `operator`, `approver`, `viewer`.
Las contraseñas se generan con `yarn chaski:identity:up` y solo están en el `.env`
local. El login mapea el nombre verificado a una entidad existente del catálogo;
no existe fallback por email ni invitado. Al salir se borra la cookie de renovación
y se revoca el refresh token OIDC; los JWT ya emitidos conservan su caducidad.
El login siguiente exige credenciales aunque Keycloak conserve su cookie SSO.

El operador y el desarrollador pueden crear tareas. El servidor comprueba que el
owner sea un grupo propio permitido. El aprobador y el lector no pueden crear.
Las tareas y sus logs solo son visibles para su creador. La política deniega
permisos desconocidos, registro arbitrario de entidades, dry-run de templates
libres y acciones Scaffolder distintas de `chaski:service:generate`.
Las decisiones se registran sin tokens en los logs de permisos; la cadena de
auditoría persistente de producto pertenece a H07 y todavía no está implementada.
Los permisos de promoción/Fix/rollback son contratos: esas operaciones aún no existen.

## Crear un servicio

1. Inicia infraestructura, identidad y portal según `arranque-local.md`.
2. Entra como developer u operator y abre `/create`.
3. Elige **Microservicio local Chaski**. Usa un nombre `chaski-...`, descripción,
   grupo propio, sistema `chaski-demo`, visibilidad pública y runtime `node24`.
4. Para publicar, marca **Publicar en GitHub y registrar en el catálogo**, usa un
   nombre `chaski-demo-...` y una clave estable. Consulta [publicación y recuperación](publicacion-github.md).
   Sin marcar esa opción, la generación continúa siendo local.
5. Revisa y crea. La tarea muestra un directorio local bajo
   `chaski/runtime/generated/<task-id>` y, si publicaste, URL y SHA del repositorio.
   Los archivos permanecen al reiniciar. Sigue el README del servicio para ejecutarlo.
   Publicar y registrar en catálogo no despliega el servicio ni aprueba su calidad.

La plantilla incluye Fastify 5.12.8, TypeScript 5.9.3, Vitest 5.1.2, Vite 8.4.0,
Yarn 4.13.0 y Node 24.22.0 para Docker. Versión vigente `microservice-v2` (D020): la etapa
final de la imagen sube `musl`/`zlib` a versiones corregidas y elimina npm, corepack y
yarn, que no se usan en ejecución; Trivy pasó de 9 HIGH a 0 HIGH/CRITICAL. Las
operaciones creadas con `microservice-v1` conservan su versión y su replay. El lockfile del workload es independiente
porque es un artefacto destinado a un repositorio nuevo, no otra app Backstage.
Helm 3.19.0 se valida mediante contenedor; no exige instalar Helm en Windows.
HPA e Ingress son opcionales; activar sus flags no instala sus controladores.

## Verificar (PowerShell o Bash, Node compatible activo)

```text
node .yarn/releases/yarn-4.13.0.cjs run chaski:smoke
node .yarn/releases/yarn-4.13.0.cjs run chaski:template:smoke
node .yarn/releases/yarn-4.13.0.cjs run chaski:template:ui
node .yarn/releases/yarn-4.13.0.cjs run chaski:techdocs:build
node .yarn/releases/yarn-4.13.0.cjs workspace backend test --ci --watchAll=false --runInBand
node .yarn/releases/yarn-4.13.0.cjs workspace @internal/backstage-plugin-chaski-backend test --ci --watchAll=false --runInBand
```

Las pruebas OIDC usan Chromium de Playwright y las credenciales demo locales.
Si falta el navegador, instala el correspondiente con
`node .yarn/releases/yarn-4.13.0.cjs exec playwright install chromium`.
No se guardan cookies, tokens ni trazas del login. Template smoke crea tareas y
directorios locales reales; prueba ownership ajeno, aislamiento entre usuarios,
403 por rol y generación equivalente salvo el manifest de taskId/autor.

## GitHub: H04 parcial

`yarn chaski:github:preflight` inicia una sesión real de operator y consulta
`GET /api/chaski/github/preflight`. Devuelve código 1 si está deshabilitado o
bloqueado. No realiza escrituras. La configuración opcional está comentada en
`.env.example` como `APP_CONFIG_chaski_github_*`; agrega los valores solo a `.env`.
El token es backend-only. El prefijo debe comenzar por `chaski-`.

Un token válido prueba identidad y acceso al owner, pero no demuestra por sí solo
que pueda crear repositorios o proteger ramas. En `mscgh-poc` se comprobó creación
privada, escritura del servicio, registro en catálogo y replay con igual SHA.
La demo histórica privada devolvió 403 para protección. La política vigente usa
demos nuevas públicas y protección gratuita, comprobada con `chaski:github:protect-demo`.
La escritura de PR y commit statuses se probó realmente en S012 (ver la tabla de
permisos mínimos en [publicacion-github.md](publicacion-github.md)).
Para el flujo completo se necesitan permisos de creación en
el owner, Contents y Pull requests de escritura y Commit statuses de escritura;
Administration solo si se pretende configurar protección. No se requieren
workflows de GitHub Actions para el runner local. El alcance exacto debe revisarse
según PAT clásico/fine-grained o GitHub App y políticas de la organización.

Sin owner/prefijo/token no se crea ningún repositorio. El bootstrap idempotente y
registro remoto están implementados; sus comandos y límites están en
[publicacion-github.md](publicacion-github.md). La protección se describe en
[el bloqueo 02](../../bloqueante/02_PROTECCION_RAMA.md). H04–H05 están cerrados; H06–H14 siguen pendientes.
