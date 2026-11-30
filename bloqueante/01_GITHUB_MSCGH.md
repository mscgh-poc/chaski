# H04: credencial del backend para mscgh-poc

## Qué quiero hacer

**Política vigente D016:** demos nuevas públicas en GitHub Free, repositorio principal
sin cambio de visibilidad. Las instrucciones privadas inferiores son historia del
bloqueo ya resuelto; no requieren otro token ni se deben repetir. Para el flujo
actual usa `chaski/docs/publicacion-github.md`.

**ESTADO ACTUAL: RESUELTO para identidad y publicación (H04.1/H04.2).**
El token local ya fue configurado y la organización lo aprobó. Se verificó login
GitHub, creación privada, escritura de contenidos y lectura desde Catalog.
Repo real: `mscgh-poc/chaski-demo-items-h04`, SHA
`b27d06f54ba951cf768140042213269b1a9f3426`.
No vuelvas a crear el token por las instrucciones históricas de abajo.
El bloqueo vigente de protección de rama está en `02_PROTECCION_RAMA.md`.

Publicar los microservicios generados en repositorios privados con prefijo
`chaski-demo-` dentro de **mscgh-poc**, y registrar cada servicio en el catálogo.
El repositorio **mscgh-poc/chaski** contiene la plataforma; no será sobrescrito
por las plantillas. `chaski-demo-` es el prefijo conservador configurado para demos.

## Qué encontré

- El remoto local ya apunta a `https://github.com/mscgh-poc/chaski.git`.
- El conector GitHub de esta sesión encuentra el repositorio y reporta permisos
  administrativos. Ese acceso pertenece al conector, no entrega un token al
  proceso Node que ejecuta Chaski en tu computadora.
- No existe `APP_CONFIG_chaski_github_token` ni `GITHUB_TOKEN` en el entorno/.env.
- Organización y prefijo ya quedaron configurados en `app-config.chaski.yaml`.
- Hay API de reservas persistentes e idempotentes. La publicación y su
  recuperación remota aún están pendientes de implementación y verificación.

## Qué debes hacer tú

1. Crea un **fine-grained personal access token** para el resource owner
   `mscgh-poc`, con caducidad corta para la demo. Tu cuenta debe ser miembro de
   esa organización y tener autorización para crear repositorios privados.
2. Configura acceso suficiente para los repos nuevos que se crearán. Seleccionar
   únicamente `chaski` no garantiza acceso a futuros repositorios. Si la política
   de la organización exige aprobación del token, apruébalo antes de continuar.
3. Permisos del flujo: **Repository creation: write**, **Contents: read/write**,
   **Pull requests: read/write**, **Commit statuses: read/write** y lectura de
   **Members** de la organización para el preflight actual. Si Repository creation
   no aparece en tu interfaz, avísame; Administration: write es la alternativa
   más amplia. Para configurar protección de rama también hará falta
   Administration: write, pero puede añadirse al abordar H04.3.
4. En el `.env` local de esta carpeta, agrega (sin comitearlo):

```dotenv
APP_CONFIG_chaski_github_enabled=true
APP_CONFIG_chaski_github_owner=mscgh-poc
APP_CONFIG_chaski_github_repoPrefix=chaski-demo-
APP_CONFIG_chaski_github_token=REEMPLAZAR_SOLO_EN_TU_ENV_LOCAL
```

5. Reinicia `chaski:dev` para que el backend cargue la configuración nueva.

## Qué necesito que me digas

Solo: **«Ya configuré el token en .env»**, si quedó aprobado por la organización
y si mantienes el prefijo `chaski-demo-`. No pegues el token ni envíes `.env`.
Si prefieres una GitHub App, dime eso: el adapter actual usa PAT de usuario y
habrá que implementar obtención/renovación del token de instalación.

## Qué haré después

Comprobar identidad y permisos reales; conectar las reservas a publicación
Scaffolder, reanudar fallos sin duplicar repos y verificar catálogo/branch protection.
Un preflight correcto no demuestra por sí solo que las escrituras estén permitidas.
H05 y los hitos dependientes seguirán pendientes hasta cerrar este flujo real.

## Referencias oficiales

- [Creación de repositorios de organización](https://docs.github.com/en/rest/repos/repos#create-an-organization-repository).
- [Permiso específico de creación de repositorios](https://github.blog/changelog/2026-10-13-github-app-improvements-for-least-privilege-and-management/).

## Probar la parte local (PowerShell o Bash)

Con el portal y Keycloak iniciados, desde la raíz y con Node compatible:

```text
node .yarn/releases/yarn-4.13.0.cjs run chaski:bootstrap:reserve chaski-demo-items demo-reserva-001
```

Repetir nombre y clave devuelve la misma operación. Cambiar el nombre usando la
misma clave devuelve 409. Solo se reserva: `published: false` y
`phase: AWAITING_PUBLICATION` son deliberados. Las reservas todavía no se pueden
cancelar ni publicar desde UI; esta es la base persistente del hito H04.2.
