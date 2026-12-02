# Chaski

Para ejecutar frontend, backend, PostgreSQL y Keycloak sin Node en Windows, usa
[Docker Desktop y Compose](chaski/docs/docker-local.md): `docker compose --env-file .env up -d --build`.
Este perfil reutiliza el proyecto y los volúmenes `chaski-local`.

Chaski extiende el monorepo Backstage de este proyecto. Los comandos de instalación, doctor, PostgreSQL, desarrollo y apagado están documentados en [chaski/docs/arranque-local.md](chaski/docs/arranque-local.md).

El perfil base ejecuta PostgreSQL local en Docker y selecciona los workspaces Backstage existentes. No necesita credenciales GitHub ni servicios cloud.

Política permanente: [AGENTS.md](AGENTS.md). Free Tier y herramientas locales/libres primero, funcionalidad real y documentación actualizada junto con el código. Los nuevos `mscgh-poc/chaski-demo-*` son públicos por defecto; se conserva la visibilidad del repositorio principal. La [guía de publicación](chaski/docs/publicacion-github.md) describe recuperación, seguridad y comprobación de protección sin servicios de pago.
