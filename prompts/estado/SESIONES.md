# Historial de sesiones de implementación

## Formato de entrada

### Snnn · Fecha · Hxx.y

- Objetivo de esta sesión:
- Cambios concretos:
- Archivos relevantes:
- Comandos/verificaciones y resultado:
- Evidencia:
- No ejecutado y por qué:
- Decisiones/bloqueos:
- Siguiente subtarea y contexto mínimo:

Mantener una entrada breve y útil para retomar; no copiar logs completos ni todo el diff.

### S001 · 2026-11-29 · H00

- Objetivo: diagnosticar la primera versión local antes de implementar producto.
- Cambios concretos: diagnóstico de checkout/equipo/integración; estado persistente actualizado.
- Archivos relevantes: `chaski/docs/diagnostico-inicial.md`, `prompts/estado/ESTADO.md`, `BLOQUEOS.md`, `DECISIONES.md`.
- Comandos/verificaciones y resultado: versiones Node/Yarn/Docker/Compose/kubectl/WSL; inventario frontend/backend/config; consultas RAM/disco/puertos/variables (solo nombres). Git no aplica aún: usuario confirma que es primera versión y no se ha subido a GitHub.
- Evidencia: `chaski/docs/diagnostico-inicial.md`.
- No ejecutado y por qué: install/build/test/start; Node 22.17 no satisface engines y no hay node_modules. No se imprimieron valores secretos ni se detuvieron procesos.
- Decisiones/bloqueos: D010; B001 cerrado como contexto inicial, B002/B003 pendientes operativos.
- Siguiente subtarea y contexto mínimo: H01.1; leer `prompts/hitos/H01_BASE_LOCAL.md`, preparar Node compatible, elegir puertos disponibles/configurables y trabajar sobre el scaffold actual.

### S002 · 2026-11-29 · H01.1

- Objetivo: dejar PostgreSQL local y el arranque Chaski preparados con scripts reproducibles.
- Cambios concretos: Compose PostgreSQL persistente/healthcheck; `.env.example`; overlays backend/frontend; doctor, infra-up y launcher que separa secretos; documentación e ignores de runtime/evidencia.
- Archivos relevantes: `chaski/infra/compose.yaml`, `chaski/scripts/`, `app-config*.yaml`, `package.json`, `.env.example`, `chaski/docs/arranque-local.md`.
- Comandos/verificaciones: sintaxis Node/package JSON y YAML código 0; Compose config código 0; `node chaski/scripts/infra-up.mjs` código 0 y PostgreSQL healthy en `127.0.0.1:5433`; doctor infra código 0; doctor base y dev se detienen correctamente por Node/dependencias. Detalles en evidencia.
- Evidencia: `chaski/evidence/dev-sessions/H01.1/verification.md`; volumen `chaski-local_postgres-data` conservado.
- No ejecutado y por qué: instalación, Backstage config:check, app/backend y smoke test; Node v22.17 no cumple engines y no hay `node_modules`.
- Decisiones/bloqueos: D010 perfil local, D011 separación de secretos, D012 PostgreSQL por esquema; B003 puertos resuelto para perfil Chaski; B002 sigue pendiente para iniciar Backstage.
- Siguiente subtarea y contexto mínimo: H01.2; leer su hito y referencias concretas. PostgreSQL ya está activo. No avanzar a H01.3 en esta sesión.

### S003 · 2026-11-29 · H01.2–H01.3

- Objetivo: integrar el portal/backend Chaski y cerrar el arranque y persistencia locales.
- Cambios concretos: plugins frontend/backend generados con el CLI del checkout; portada y marca Chaski; APIs GET de salud/capacidades con consulta real a DB; schema de configuración backend-only; migración y semilla idempotente; módulo permission deny-all temporal y retirada de Scaffolder; plugin Auth guest; smoke reproducible; parada de procesos descendientes corregida para Windows.
- Archivos relevantes: `plugins/chaski*`, `packages/app/src/App.tsx`, `packages/app/src/modules/nav/`, `packages/backend/src/`, `app-config.yaml`, `package.json`, `yarn.lock`, `chaski/scripts/`, `chaski/docs/arranque-local.md`.
- Comandos/verificaciones y resultado: `yarn install --immutable` código 0 (advertencias de peer deps del scaffold); config checks strict/frontend código 0; builds app/backend código 0; tests backend 3/3 y frontend 3/3 con `--ci --watchAll=false --runInBand`; lint backend/frontend plugins y app código 0; doctor código 0; smoke cuatro checks OK. PostgreSQL reiniciado healthy; backend reiniciado; APIs 200 y fila `profile` count=1. `yarn run chaski:dev` arrancó; tras Ctrl+C no quedaron listeners ni procesos Backstage en 3000/7008.
- Evidencia: `chaski/evidence/dev-sessions/H01.2-H01.3/verification.md`.
- No ejecutado: OIDC/RBAC real, contenido de catálogo y Scaffolder funcional; pertenecen a H02/H03. No se hicieron cambios remotos ni se inicializó Git.
- Decisiones/bloqueos: D013 deny-all temporal reemplaza la política allow-all del scaffold; B002 cerrado. No hay bloqueos externos actuales para H02.
- Siguiente subtarea y contexto mínimo: H02.1; leer `prompts/hitos/H02_CATALOGO_Y_ROLES.md` y referencias que indique.
