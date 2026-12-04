# Publicación real y recuperación

En `/create`, el template **Microservicio local Chaski** permite elegir publicación
pública por defecto en GitHub Free. Usa un nombre `chaski-demo-...`, tu grupo propietario y una clave de
operación estable de 8–128 letras, números, guiones o guiones bajos.

El flujo genera los archivos, reserva una operación y publica en `mscgh-poc`.
El resultado muestra URL, SHA y operationId. Catalog registra una URL ligada al
SHA publicado; no sigue automáticamente futuros commits (eso corresponderá al
flujo posterior). El repo de plataforma `mscgh-poc/chaski` queda fuera del prefijo.

## Reintentar

Si se interrumpe, vuelve a crear la tarea **con la misma clave y parámetros**.
La operación retorna el resultado previo si terminó. Si falló el registro en
Catalog, continúa desde el commit existente. Reutilizar una clave con otro nombre,
grupo o contenido devuelve conflicto; tampoco adopta un repo preexistente ajeno.
Los estados intermedios y errores redactados permanecen en PostgreSQL.

Cada reserva guarda `visibility`: nuevas reservas públicas; las anteriores
conservan `private`. Un reintento nunca cambia la visibilidad de un repositorio.
La plantilla actual solo admite `public`; para una demo nueva usa otro nombre
y clave. Las reservas nuevas registran `templateVersion: microservice-v2`; una
reserva anterior conserva su versión, y una operación ya completada responde con su
resultado aunque el skeleton haya cambiado después (no vuelve a escribir en GitHub).
Demo v2: `chaski-demo-items-v2`, SHA `de7fca7327df278fc6ecf7e356fe41231912d7dc`. Cambiar el skeleton (incluso su README) cambia el hash de fuentes:
la recuperación histórica debe usar sus artefactos originales.

API autenticada (solo actor de la operación y grupo autorizado):

- `POST /api/chaski/bootstrap/reservations`, header `Idempotency-Key`, body
  `{ "name": "chaski-demo-ejemplo", "groupOwner": "group:default/chaski-development" }`.
- `POST /api/chaski/bootstrap/reservations/<id>/publish`, body `{ "taskId": "UUID" }`.
  La tarea debe tener artefactos generados por ese usuario y para ese servicio.
- `GET /api/chaski/bootstrap/reservations/<id>` muestra fase, SHA y error seguro.

No se ejecuta código del workload dentro del backend durante la publicación.
Solo se publican nombres de archivos del skeleton confiable; se excluyen secretos,
dependencias, builds y archivos ajenos. No se guarda el token en el repositorio.
Se rechazan fuentes con el token configurado, tokens GitHub conocidos o cabeceras
de claves privadas antes de cualquier llamada remota. Esta detección acotada no
sustituye la revisión de datos: usa solo código y descripciones demo sin secretos.
`private: true` en package.json evita publicar en npm, no define visibilidad GitHub.

## Comandos de comprobación (PowerShell o Bash desde la raíz)

Con Node compatible y portal/Keycloak iniciados:

```text
node .yarn/releases/yarn-4.13.0.cjs run chaski:github:preflight
node .yarn/releases/yarn-4.13.0.cjs run chaski:github:publish-demo
node .yarn/releases/yarn-4.13.0.cjs run chaski:github:verify-demo
node .yarn/releases/yarn-4.13.0.cjs run chaski:github:publish-ui
node .yarn/releases/yarn-4.13.0.cjs run chaski:github:protect-demo
node .yarn/releases/yarn-4.13.0.cjs run chaski:github:capabilities-demo
```

`capabilities-demo` necesita `chaski/evidence/dev-sessions/H04-free/publication.json`
(ignorado por Git). En otra máquina puede reconstruirse con datos públicos:
`id` (descripción del repo), `owner`, `name`, `commitSha` publicado y `remoteUrl`.
Es idempotente: reutiliza la rama y el PR existentes y vuelve a escribir el status.

## Permisos mínimos por operación

| Operación | Fine-grained (recomendado) | PAT clásico | Comprobado |
|---|---|---|---|
| Preflight de identidad/membresía | Organization Members: read | `read:org` | S008 |
| Crear repo en `mscgh-poc` | Administration: write (o Repository creation) | `public_repo` (`repo` si privado) | S008/S009 |
| Publicar árbol/commit/ref | Contents: write | `public_repo` | S008/S009 |
| Abrir PR | Pull requests: write | `public_repo` | S012 |
| Publicar commit status | Commit statuses: write | `repo:status` o `public_repo` | S012 |
| Leer/crear protección de rama | Administration: read/write | `public_repo` + rol admin | S009 |

No se necesitan `workflow`, `delete_repo`, `admin:org`, `admin:enterprise` ni
`audit_log`. S012 observó que el token local es un PAT clásico con esos scopes
amplios: funciona, pero excede el mínimo. Se recomienda reemplazarlo por uno
fine-grained limitado a `mscgh-poc` con los permisos de la tabla y caducidad corta.
La tabla de PAT clásico no se ha comprobado con un token reducido.

`publish-demo` y `publish-ui` realizan escritura real autorizada sobre
`mscgh-poc/chaski-demo-items-free` con la clave estable `h04-free-bootstrap-v1`.
Evidencia: `chaski/evidence/dev-sessions/H04-free`.
`verify-demo` descarga el SHA registrado a `chaski/runtime/published-free` para
compilar/probar sus fuentes; no transmite credenciales a procesos del workload.

`protect-demo` administra exclusivamente esa demo pública, verificando antes el
marcador de operación. Si no existe regla, exige una aprobación humana, descarta
aprobaciones obsoletas, incluye administradores y bloquea force-push y borrado.
Nunca reemplaza una regla existente. Un GET posterior decide VERIFIED, UNAVAILABLE
o PENDING y guarda `protection.json`. Es una herramienta de operador; no se ejecuta
automáticamente para cada publicación. El portal solo consulta (no modifica) la regla. No requiere
`chaski/quality-gate` hasta que H06 implemente su emisor real. El token necesita
Administration write para administrar reglas: es un permiso, no un servicio de pago.

## Demo propia y verificación en el portal (H04.3)

Todos los scripts de demo aceptan `--name=chaski-demo-x --key=clave --evidence=Carpeta`
(por defecto la demo S009). Recorrido completo verificado en S012 con
`chaski-demo-items-s010` (operación `dfdc7a70-45b0-4823-882b-126ddd4689b7`, SHA
`35022d922df1ead3dfec740504c1658ea8f4337c`):

```text
node chaski/scripts/github-publish-demo.mjs --name=chaski-demo-items-s010 --key=s010-portal-bootstrap-v1 --evidence=H04-s010
node chaski/scripts/repositories-ui-smoke.mjs --name=chaski-demo-items-s010 --evidence=H04-s010 --expect=PENDING
node chaski/scripts/github-protect-demo.mjs --name=chaski-demo-items-s010 --evidence=H04-s010
node chaski/scripts/repositories-ui-smoke.mjs --name=chaski-demo-items-s010 --evidence=H04-s010 --expect=VERIFIED
node chaski/scripts/github-verify-demo.mjs --name=chaski-demo-items-s010 --evidence=H04-s010
```

`repositories-ui-smoke` (`chaski:github:repositories-ui`) inicia sesión OIDC real como
developer, pulsa **Consultar protección** en el panel y compara UI y API; luego entra
como viewer y exige que no vea la tarjeta y que la API responda 404. Guarda captura
y JSON en la carpeta de evidencia. Repetir `publish-demo` con la misma clave devolvió
la misma operación y SHA desde otra tarea Scaffolder; la organización contiene un solo
repo con ese nombre. `verify-demo` descarga a `chaski/runtime/published-<nombre>`; allí
`yarn install --immutable`, `build` y `test` (6/6, 100% cobertura) se ejecutan sin el token.

## Límites comprobados

El portal incluye **Repositorios publicados**, listado paginado por actor/grupo
con acceso global del operador. **Consultar protección** lee la regla actual desde
GitHub: VERIFIED comprueba revisión humana, no aprobación de calidad. Verificado en
el portal real en S012: PENDING sin regla, VERIFIED tras `protect-demo`; UNAVAILABLE
cubierto por pruebas y por el 403 real de la demo privada S008. Las rutas
autenticadas son GET `/api/chaski/repositories` y
`/api/chaski/repositories/<id>/protection`. No modifican reglas ni visibilidad.

S009: demo pública `chaski-demo-items-free`, SHA
`f0b23029a22a69019b18e5442b14e79da01b8398`, catálogo 200 y replay desde formulario
reales. Protección VERIFIED por GET (una revisión, admins incluidos, force-push
y borrado denegados). Estado del emisor de calidad: PENDING_H06.

Creación privada y Contents: probados realmente. Recuperación de fallo de Catalog
y timeout posterior a creación: pruebas con fixtures explícitas. Replay normal
contra GitHub: probado con idéntico repo/operación/SHA. No se indujo un fallo en
GitHub real. Escritura de PR y commit statuses: probada realmente en S012 con
`chaski:github:capabilities-demo` (PR borrador #1 desde `chaski/capability-probe`,
status `chaski/capability-probe` leído por GET). Ese status solo verifica permisos;
no es un resultado de calidad y el PR no se fusiona.
La demo privada histórica devolvió 403 para protección. La ruta vigente usa una
demo pública; ver `bloqueante/02_PROTECCION_RAMA.md`.

[GitHub documenta protección en repos públicos de organizaciones Free](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches).
[Contrato de administración y lectura de reglas](https://docs.github.com/en/rest/branches/branch-protection).

El publicador usa la API Git de GitHub con árbol/commit y actualización sin force,
orquestada desde la acción Scaffolder Chaski. No es una instalación de la acción
estándar `publish:github`: se eligió este adapter para recuperar después de efectos
remotos sin reescribir la rama ni repetir la publicación cuando falla Catalog.

En PowerShell, `node chaski/scripts/github-protect-demo.mjs --name=chaski-demo-items-v2 --evidence=H06-v2 --require-quality-gate` verifica la protección de la demo con el gate obligatorio. Al crear la regla exige una aprobación humana y el SHA actualizado con la rama base. GitHub verifica ambos requisitos para fusionar.
