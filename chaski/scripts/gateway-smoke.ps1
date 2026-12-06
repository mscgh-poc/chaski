# H12.3: Smoke real Gateway Nginx local (validación nginx -t, rechazo inválido, rollback y tráfico HTTP paralelo /v1/ + /v2/).
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$skeleton = (Resolve-Path (Join-Path $PSScriptRoot '../templates/apiops/skeleton')).Path
$work = Join-Path $root 'chaski/runtime/gateway-smoke'
New-Item -ItemType Directory -Force -Path $work | Out-Null
$nginxImage = 'nginx:1.27.3-alpine'
$nodeImage = 'node:24.22.0-trixie-slim@sha256:a6155384446670e9719bdc4fd0ebe4d4b29fb32a8d6aa523da3547a6cfbcf22c'

function Invoke-DockerQuiet {
  param([string[]]$DockerArgs)
  $oldPref = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $out = & docker @DockerArgs 2>&1
    $code = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $oldPref
  }
  return [pscustomobject]@{
    ExitCode = $code
    Output   = (($out | ForEach-Object { $_.ToString() }) -join "`n").Trim()
  }
}

# 1) Generar configuración v1 controlada y validar con nginx -t
node -e "import('./chaski/infra/gateway/render-nginx.mjs').then(m => console.log(m.renderGatewayConfig([{prefix:'/v1/', upstream:'127.0.0.1:4010'}])))" | Set-Content (Join-Path $work 'nginx.conf') -Encoding ascii
Copy-Item (Join-Path $work 'nginx.conf') (Join-Path $work 'nginx.prev.conf') -Force

Write-Host '[H12.3] Validando configuración Nginx v1 con nginx -t...'
$validRes = Invoke-DockerQuiet @('run', '--rm', '--network', 'none', '-v', "${work}:/etc/nginx/chaski:ro", $nginxImage, 'nginx', '-t', '-c', '/etc/nginx/chaski/nginx.conf')
if ($validRes.ExitCode -ne 0) { throw "Validación nginx -t falló para v1: $($validRes.Output)" }

# 2) Probar rechazo de configuración inválida y rollback a nginx.prev.conf
Set-Content (Join-Path $work 'nginx.bad.conf') 'server { invalid_directive; }' -Encoding ascii
Write-Host '[H12.3] Probando rechazo esperado de configuración inválida...'
$invalidRes = Invoke-DockerQuiet @('run', '--rm', '--network', 'none', '-v', "${work}:/etc/nginx/chaski:ro", $nginxImage, 'nginx', '-t', '-c', '/etc/nginx/chaski/nginx.bad.conf')
if ($invalidRes.ExitCode -eq 0) { throw 'Configuración inválida no fue rechazada por nginx -t' }
if ($invalidRes.Output -notmatch 'not allowed|emerg|invalid') {
  throw "Salida inesperada ante config inválida: $($invalidRes.Output)"
}
Copy-Item (Join-Path $work 'nginx.prev.conf') (Join-Path $work 'nginx.conf') -Force
$rollbackRes = Invoke-DockerQuiet @('run', '--rm', '--network', 'none', '-v', "${work}:/etc/nginx/chaski:ro", $nginxImage, 'nginx', '-t', '-c', '/etc/nginx/chaski/nginx.conf')
if ($rollbackRes.ExitCode -ne 0) { throw "Rollback de configuración Nginx falló: $($rollbackRes.Output)" }

# 3) Probar tráfico HTTP real hacia APIOps v1 y ruta paralela v2 en red efímera
$suffix = [guid]::NewGuid().ToString('N').Substring(0, 8)
$netName = "chaski-gw-net-$suffix"
$apiV1Name = "chaski-apiops-v1-$suffix"
$apiV2Name = "chaski-apiops-v2-$suffix"
$gwName = "chaski-gw-$suffix"
$gwPort = 18088

node -e "import('./chaski/infra/gateway/render-nginx.mjs').then(m => console.log(m.renderGatewayConfig([{prefix:'/v1/', upstream:'${apiV1Name}:8080'},{prefix:'/v2/', upstream:'${apiV2Name}:8081'}])))" | Set-Content (Join-Path $work 'nginx.live.conf') -Encoding ascii

try {
  $netRes = Invoke-DockerQuiet @('network', 'create', $netName)
  if ($netRes.ExitCode -ne 0) { throw "No se pudo crear red efímera: $($netRes.Output)" }

  $v1Res = Invoke-DockerQuiet @('run', '-d', '--name', $apiV1Name, '--network', $netName, '-v', "${skeleton}:/work:ro", '-w', '/work', $nodeImage, 'node', 'src/server.mjs')
  if ($v1Res.ExitCode -ne 0) { throw "No se pudo iniciar APIOps v1: $($v1Res.Output)" }

  $v2Script = "import('node:http').then(({createServer})=>createServer((req,res)=>{res.setHeader('content-type','application/json');res.setHeader('x-content-type-options','nosniff');if(req.url==='/v2/status'){res.writeHead(200);res.end(JSON.stringify({version:'v2',status:'ok'}));}else{res.writeHead(404);res.end(JSON.stringify({error:'Not found'}));}}).listen(8081,'0.0.0.0'))"
  $v2Res = Invoke-DockerQuiet @('run', '-d', '--name', $apiV2Name, '--network', $netName, $nodeImage, 'node', '-e', $v2Script)
  if ($v2Res.ExitCode -ne 0) { throw "No se pudo iniciar API v2 paralela: $($v2Res.Output)" }

  $gwStart = Invoke-DockerQuiet @('run', '-d', '--name', $gwName, '--network', $netName, '-p', "127.0.0.1:${gwPort}:8088", '-v', "${work}:/etc/nginx/chaski:ro", $nginxImage, 'nginx', '-g', 'daemon off;', '-c', '/etc/nginx/chaski/nginx.live.conf')
  if ($gwStart.ExitCode -ne 0) { throw "No se pudo iniciar Gateway Nginx: $($gwStart.Output)" }

  $liveCheck = Invoke-DockerQuiet @('exec', $gwName, 'nginx', '-t', '-c', '/etc/nginx/chaski/nginx.live.conf')
  if ($liveCheck.ExitCode -ne 0) { throw "Configuración viva del Gateway inválida: $($liveCheck.Output)" }

  $ready = $false
  for ($i = 0; $i -lt 20; $i++) {
    try {
      $gwHealth = Invoke-RestMethod "http://127.0.0.1:${gwPort}/gateway/health" -TimeoutSec 2
      if ($gwHealth.status -eq 'ok' -and $gwHealth.gateway -eq 'nginx-local') {
        $ready = $true
        break
      }
    } catch {
      Start-Sleep -Milliseconds 300
    }
  }
  if (-not $ready) { throw 'Gateway Nginx no respondió en /gateway/health' }

  $v1Resp = Invoke-WebRequest "http://127.0.0.1:${gwPort}/v1/items" -UseBasicParsing -TimeoutSec 5
  if ($v1Resp.StatusCode -ne 200) { throw "GET /v1/items devolvió $($v1Resp.StatusCode)" }
  if ($v1Resp.Headers['X-Content-Type-Options'] -ne 'nosniff') { throw 'Falta cabecera nosniff en /v1/items' }
  $v1Body = $v1Resp.Content | ConvertFrom-Json
  if ($v1Body[0].id -ne 'item-1') { throw 'Carga útil inesperada en /v1/items' }

  $v2Resp = Invoke-RestMethod "http://127.0.0.1:${gwPort}/v2/status" -TimeoutSec 5
  if ($v2Resp.version -ne 'v2' -or $v2Resp.status -ne 'ok') { throw 'Ruta paralela /v2/status falló' }

  # Verificar que un intento de recarga inválido se bloquea y /v1/ sigue respondiendo
  $badLive = Invoke-DockerQuiet @('exec', $gwName, 'nginx', '-t', '-c', '/etc/nginx/chaski/nginx.bad.conf')
  if ($badLive.ExitCode -eq 0) { throw 'Recarga con config inválida no fue bloqueada' }
  $v1AfterBad = Invoke-WebRequest "http://127.0.0.1:${gwPort}/v1/items" -UseBasicParsing -TimeoutSec 5
  if ($v1AfterBad.StatusCode -ne 200) { throw 'Gateway dejó de servir /v1/items tras bloqueo de config inválida' }

  Write-Host '[H12.3] OK: nginx -t, rechazo inválido, rollback y enrutamiento HTTP paralelo (/v1/ y /v2/) verificados.'
} finally {
  Invoke-DockerQuiet @('rm', '-f', $gwName, $apiV1Name, $apiV2Name) | Out-Null
  Invoke-DockerQuiet @('network', 'rm', $netName) | Out-Null
}
