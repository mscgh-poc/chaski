# Chaski

Chaski es un portal local construido sobre Backstage. El perfil base sirve la
aplicación y el backend desde el checkout, y persiste datos de plugins en
PostgreSQL local.

## Componentes del catálogo

El catálogo de referencia relaciona el portal con el grupo de desarrollo, la
API de estado y el recurso PostgreSQL. Las relaciones `owner`, `partOf`,
`providesApi` y `dependsOn` se derivan de esas entidades y referencias.

## Estado del perfil

La página de inicio y `GET /api/chaski/health` consultan el backend y la base de
datos actuales. Una dependencia sin respuesta se informa como no disponible;
no se sustituye con datos de ejemplo.

El proveedor guest es temporal y los permisos de escritura se deniegan hasta
completar la identidad y autorización de H02.
