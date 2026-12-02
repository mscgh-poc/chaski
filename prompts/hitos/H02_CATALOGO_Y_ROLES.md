# H02 · Catálogo, identidad local y autorización

**Dependencias:** H01.  
**Contexto mínimo:** este archivo, `prompts/estado/ESTADO.md`, reglas de trabajo y las secciones pertinentes de 04_CONTRATOS_Y_DATOS.md · 05_SEGURIDAD_Y_GATES.md · 06_EXPERIENCIA_PORTAL.md.

## Objetivo y subtareas

Establecer quién es cada usuario y qué puede hacer, antes de dar permisos de aprovisionamiento.

### H02.1 · Modelo del catálogo

Crear System Chaski Demo, grupos de desarrollo/operación/aprobación/lectura, usuarios demo y un Component de referencia con API y Resource. Validar YAML, nombres, relaciones owner/partOf/providesApi/dependsOn y referencias reales. Configurar Catalog para leer entidades locales, sin registrar URLs arbitrarias. Añadir TechDocs básico de Chaski usando publicación/build local del plugin disponible.

### H02.2 · Login local OIDC

Levantar Keycloak local con realm exportable sin contraseñas reales. Generar credenciales fuera de Git y configurar issuer/callback/client compatibles con la red host/contenedor. Integrar proveedor OIDC soportado por el checkout y resolver a entidades existentes. Probar login/logout con dos identidades diferentes. No habilitar creación automática de admins por email ni sign-in sin entidad para el perfil final.

### H02.3 · Política efectiva

Implementar permisos Chaski y reemplazar allow-all en el perfil Chaski. Proteger rutas propias y acciones Scaffolder, además de la UI. Aplicar ownership a lecturas sensibles y mutaciones. Registrar auditoría de decisiones sin tokens. Sembrar grupos idempotentemente sin duplicar entidades.

Entregables: realm local, entidades YAML, política de permisos, resolución de identidad y tests de API.

## Criterios de aceptación del hito

- Developer, operator, approver y viewer tienen identidades distintas verificadas.
- Viewer recibe 403 en POST manual; un developer no puede aprobar prod-local.
- Catálogo muestra owner, API y dependencias navegables.
- La UI oculta/deshabilita acciones según permiso y el servidor lo hace cumplir.
- T02 pasa y el modo invitado ya no permite operaciones reales.

## Cierre de cada sesión

Continuar por unidades verificables mientras exista trabajo autorizado e independiente (AGENTS.md vigente). Guardar evidencia de la comprobación y actualizar estado, decisiones y bloqueos. Indicar el siguiente ID concreto. Si una aceptación depende de credenciales o hardware ausentes, marcarla pendiente; no fabricar un resultado ni completar otro hito para ocultar el bloqueo.
