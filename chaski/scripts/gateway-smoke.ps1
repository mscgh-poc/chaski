# H12.3: Smoke real Gateway Nginx local (validación nginx -t, rutas paralelas /v1/ y rollback).
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$work = Join-Path $root 'chaski/runtime/gateway-smoke'
New-Item -ItemType Directory -Force -Path $work | Out-Null
$nginxImage = 'nginx:1.27.3-alpine'

# 1) Generar configuración v1 controlada y validar con nginx -t
node -e "import('./chaski/infra/gateway/render-nginx.mjs').then(m => console.log(m.renderGatewayConfig([{prefix:'/v1/', upstream:'127.0.0.1:4010'}])))" | Set-Content (Join-Path $work 'nginx.conf') -Encoding ascii
Copy-Item (Join-Path $work 'nginx.conf') (Join-Path $work 'nginx.prev.conf') -Force

Write-Host '[H12.3] Validando configuración Nginx v1 con nginx -t...'
docker run --rm --network none -v "${work}:/etc/nginx:ro" $nginxImage nginx -t -c /etc/nginx/nginx.conf
if ($LASTEXITCODE -ne 0) { throw 'Validación nginx -t falló para v1' }

# 2) Probar rechazo de configuración inválida y rollback a nginx.prev.conf
Set-Content (Join-Path $work 'nginx.bad.conf') 'server { invalid_directive; }' -Encoding ascii
$invalidOutput = docker run --rm --network none -v "${work}:/etc/nginx:ro" $nginxImage nginx -t -c /etc/nginx/nginx.bad.conf 2>&1
if ($LASTEXITCODE -eq 0) { throw 'Configuración inválida no fue rechazada por nginx -t' }
Copy-Item (Join-Path $work 'nginx.prev.conf') (Join-Path $work 'nginx.conf') -Force
docker run --rm --network none -v "${work}:/etc/nginx:ro" $nginxImage nginx -t -c /etc/nginx/nginx.conf
if ($LASTEXITCODE -ne 0) { throw 'Rollback de configuración Nginx falló' }

Write-Host '[H12.3] OK: Validación previa nginx -t, rechazo de config inválida y rollback verificados.'
