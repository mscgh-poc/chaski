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
y clave. Cambiar el skeleton (incluso su README) cambia el hash de fuentes:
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
```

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
automáticamente para cada publicación ni se muestra aún en el portal. No requiere
`chaski/quality-gate` hasta que H06 implemente su emisor real. El token necesita
Administration write para administrar reglas: es un permiso, no un servicio de pago.

## Límites comprobados

El portal incluye **Repositorios publicados**, listado paginado por actor/grupo
con acceso global del operador. **Consultar protección** lee la regla actual desde
GitHub: VERIFIED comprueba revisión humana, no aprobación de calidad. Las rutas
autenticadas son GET `/api/chaski/repositories` y
`/api/chaski/repositories/<id>/protection`. No modifican reglas ni visibilidad.

S009: demo pública `chaski-demo-items-free`, SHA
`f0b23029a22a69019b18e5442b14e79da01b8398`, catálogo 200 y replay desde formulario
reales. Protección VERIFIED por GET (una revisión, admins incluidos, force-push
y borrado denegados). Estado del emisor de calidad: PENDING_H06.

Creación privada y Contents: probados realmente. Recuperación de fallo de Catalog
y timeout posterior a creación: pruebas con fixtures explícitas. Replay normal
contra GitHub: probado con idéntico repo/operación/SHA. No se indujo un fallo en
GitHub real. Permisos de escritura de PR y commit statuses aún no se han probado.
La demo privada histórica devolvió 403 para protección. La ruta vigente usa una
demo pública; ver `bloqueante/02_PROTECCION_RAMA.md`.

[GitHub documenta protección en repos públicos de organizaciones Free](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches).
[Contrato de administración y lectura de reglas](https://docs.github.com/en/rest/branches/branch-protection).

El publicador usa la API Git de GitHub con árbol/commit y actualización sin force,
orquestada desde la acción Scaffolder Chaski. No es una instalación de la acción
estándar `publish:github`: se eligió este adapter para recuperar después de efectos
remotos sin reescribir la rama ni repetir la publicación cuando falla Catalog.
