# Runbook local (Windows PowerShell + Docker Desktop Linux)

Ejecutar desde la raíz del repositorio. Node Windows 22 no es requisito para la app: Backstage usa Node 24.22.0 en el contenedor.

## Sincronizar e iniciar

```powershell
git status -sb
git pull --rebase origin main
docker version
docker compose --env-file .env up -d --build
docker compose ps
Invoke-WebRequest http://localhost:7008/api/chaski/health -UseBasicParsing
Invoke-WebRequest http://localhost:3000 -UseBasicParsing
```

No publicar valores del `.env` ni salida de configuración Compose resuelta. No borrar datos. Si un servicio requiere reinicio: `docker compose restart backstage`; para actualizar imagen: `docker compose --env-file .env up -d --build backstage`.

## Validaciones conocidas

```powershell
docker compose exec -T -e CI=true backstage node .yarn/releases/yarn-4.13.0.cjs tsc --noEmit
docker compose exec -T -e CI=true backstage node .yarn/releases/yarn-4.13.0.cjs --cwd plugins/chaski-backend backstage-cli package test --runInBand --watch=false
& ./chaski/scripts/iac-policy-smoke.ps1
& ./chaski/scripts/function-smoke.ps1
& ./chaski/scripts/apiops-smoke.ps1
& ./chaski/scripts/gateway-smoke.ps1
```

El comando gateway tiene una incidencia documentada: comprobar su exit code completo antes de reportarlo verde. `kind-smoke.ps1` requiere kind/kubeconfig/evidencia REAL_LOCAL apta y no debe alimentarse con simulaciones. Revisar `chaski/docs/kubernetes-local.md` antes de alterar el clúster. Los smokes efímeros pueden limpiar sus propios contenedores y redes; nunca deben eliminar volúmenes de las bases existentes.

## Evidencia y revisión

Mantener reportes resumidos/redactados bajo `chaski/evidence/dev-sessions/` (ignorado por Git). Tras cada bloque, actualizar `prompts/estado/ESTADO.md`, `SESIONES.md`, el hito relacionado y el informe de pendientes. Ejecutar `git diff --check`, revisar `git status`, confirmar que `.env` no está staged y abrir PR a `main`.
