# Chaski

Para ejecutar frontend, backend, PostgreSQL y Keycloak sin Node en Windows, usa
[Docker Desktop y Compose](chaski/docs/docker-local.md): `docker compose -p chaski-local --env-file .env -f chaski/infra/compose.yaml up -d --build`.
Este perfil reutiliza el proyecto y los volúmenes `chaski-local`.

Chaski extiende el monorepo Backstage de este proyecto. Documentación operativa y de entrega:
- Arranque local y comandos: [chaski/docs/arranque-local.md](chaski/docs/arranque-local.md)
- Entrega académica, manual developer/operator, matriz RF/RNF, benchmark AS-IS/TO-BE y limitaciones: [chaski/docs/entrega-final.md](chaski/docs/entrega-final.md)
- Verificación reproducible integral (`chaski:verify`): `node chaski/scripts/verify.mjs`
- Empaquetado académico verificable sin secretos (`chaski:evidence:package`): `node chaski/scripts/package-evidence.mjs`

El perfil base ejecuta PostgreSQL local en Docker y selecciona los workspaces Backstage existentes. No necesita credenciales GitHub ni servicios cloud.

Política permanente: [AGENTS.md](AGENTS.md). Free Tier y herramientas locales/libres primero, funcionalidad real y documentación actualizada junto con el código. Los nuevos `mscgh-poc/chaski-demo-*` son públicos por defecto; se conserva la visibilidad del repositorio principal. La [guía de publicación](chaski/docs/publicacion-github.md) describe recuperación, seguridad y comprobación de protección sin servicios de pago.
