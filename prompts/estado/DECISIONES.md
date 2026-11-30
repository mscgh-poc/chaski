# Registro de decisiones

Las decisiones iniciales D001–D009 están definidas por este plan. La implementación debe confirmar compatibilidad y registrar cualquier cambio con evidencia. No reemplazar decisiones anteriores sin historial.

| ID | Decisión inicial | Razón |
|---|---|---|
| D001 | Mantener raíz del clon Backstage con prompts/ | Estructura indicada por el usuario |
| D002 | Plugins Backstage y un runner separado | Reutilización y ejecución aislada |
| D003 | PostgreSQL outbox/cola | EDA durable con infraestructura mínima |
| D004 | Polling GitHub real | Sin endpoint público ni túnel |
| D005 | kind y GitOps local | Kubernetes real sin aprovisionar nube |
| D006 | Keycloak local OIDC | Identidad y roles reales para la demo |
| D007 | Política final HIGH/CRITICAL bloqueante | Resolver contradicción SCA del informe de forma estricta |
| D008 | Fix aislado, 50 líneas, reanálisis y revisión | Control humano y prevención de bucles |
| D009 | Evidencias con hashes, sin promesa WORM | Límite verificable del almacenamiento local |

## Plantilla para decisiones nuevas

### D010 · Título

- Fecha, hito y estado: pendiente de registrar.
- Problema y evidencia observada:
- Opciones consideradas:
- Decisión:
- Consecuencias y riesgos reales:
- Archivos/contratos afectados:
- Verificación:

No completar esta plantilla con decisiones ficticias.

### D010 · Perfil explícito de configuración local Chaski

- Fecha, hito y estado: 2026-11-29, propuesta H00, implementada H01.1.
- Problema y evidencia observada: `app-config.yaml` pertenece al scaffold; incluye interpolación de GitHub, SQLite en memoria, entidades demo y configuración guest, mientras el arranque local base debe poder funcionar sin credenciales GitHub y con persistencia local.
- Decisión: `chaski:dev` carga explícitamente base + perfil Chaski para backend y base + perfil frontend separado para la app. La configuración base no exige token GitHub, Chaski deshabilita GitHub y reemplaza las ubicaciones de catálogo demo por lista vacía. PostgreSQL local es requisito del modo desarrollo.
- Consecuencias y riesgos reales: autenticación guest y política temporal de solo lectura se limitan al perfil local; OIDC/RBAC reemplazan este estado en H02. GitHub se habilita en H04.
- Archivos/contratos afectados: `app-config.yaml`, `app-config.chaski.yaml`, `app-config.frontend.chaski.yaml`, scripts de `chaski/`.
- Verificación: Compose config y runtime PostgreSQL saludables; doctor `infra` OK. Inicio de Backstage queda pendiente por Node/dependencias.

### D011 · Separación de entorno frontend/backend en desarrollo

- Fecha, hito y estado: 2026-11-29, H01.1, implementada.
- Problema y evidencia observada: `POSTGRES_PASSWORD` y futuras credenciales GitHub/runner son de backend y no deben llegar al proceso frontend.
- Decisión: el script lanza `backend` y `app` por separado, usa overlays distintos y filtra del entorno frontend variables de secretos, PostgreSQL, runner/webhook.
- Consecuencias y riesgos reales: futuras variables secretas deben coincidir con el filtro del launcher.
- Archivos/contratos afectados: `chaski/scripts/dev.mjs`, `app-config.frontend.chaski.yaml`, `app-config.chaski.yaml`.
- Verificación: sintaxis Node validada y filtro revisado; arranque real pendiente de Node compatible y dependencias.

### D012 · Un database PostgreSQL con esquema aislado por plugin

- Fecha, hito y estado: 2026-11-29, H01.1, implementada.
- Problema y evidencia observada: el perfil base necesita una única base PostgreSQL local y nombres aislados para cada plugin.
- Decisión: usar `backend.database.pluginDivisionMode: schema` sobre la base `chaski`, manteniendo esquemas separados por plugin.
- Consecuencias y riesgos reales: aislamiento lógico por esquema dentro de una base, no aislamiento de usuarios; se podrá ampliar a bases/usuarios separados para servicios Chaski cuando se implemente su plugin.
- Archivos/contratos afectados: `app-config.chaski.yaml`, `.env.example`.
- Verificación: `config:check` pasó y los endpoints consultaron PostgreSQL; migración/semilla sobrevivieron reinicios backend y PostgreSQL en H01.3.

### D013 · Acceso local temporal de invitado en modo solo lectura

- Fecha, hito y estado: 2026-11-29, H01.2–H01.3, temporal hasta H02.2.
- Problema y evidencia observada: el scaffold habilitaba `allow-all` y registraba Scaffolder antes de que existieran los roles de Chaski.
- Decisión: la política temporal devuelve ALLOW solo para permisos cuyo atributo `action` sea `read` y DENY para el resto; Scaffolder no se registra. El frontend Auth usa guest mientras se prepara OIDC local.
- Consecuencias y riesgos reales: guest permite consultar el catálogo durante H01/H02.1, pero no crear ni ejecutar operaciones; se reemplazará en H02.2. El perfil sigue limitado a loopback.
- Archivos/contratos afectados: `packages/backend/src/modules/chaski-read-only-policy.ts`, `packages/backend/src/index.ts`, `packages/app/src/App.tsx`.
- Verificación: smoke obtiene identidad guest, lee las entidades esperadas y consulta `catalog.entity.create`; lectura ALLOW y creación DENY.
