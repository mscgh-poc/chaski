# H12.1: Smoke real Function HTTP + Storage Queue con Azurite en Docker.
$ErrorActionPreference = 'Stop'
$skeleton = (Resolve-Path (Join-Path $PSScriptRoot '../templates/function/skeleton')).Path

Push-Location $skeleton
try {
  $project = 'chaski-function-smoke-' + [guid]::NewGuid().ToString('N')
  docker compose -p $project up -d --wait --wait-timeout 120
  if ($LASTEXITCODE -ne 0) { throw 'No se pudo iniciar el proyecto de prueba.' }
  $health = Invoke-RestMethod http://127.0.0.1:7071/api/health
  if ($health.status -ne 'ok') { throw 'Health check falló' }
  $enq = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:7071/api/enqueue -ContentType 'application/json' -Body '{"event":"h12.azurite.smoke"}'
  if ($enq.mode -ne 'azurite') { throw 'No se encoló en Azurite real' }
  $poll = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:7071/api/poll
  $list = Invoke-RestMethod http://127.0.0.1:7071/api/processed
  if (@($list.items | Where-Object event -eq 'h12.azurite.smoke').Count -ne 1) { throw 'Falta la confirmación del mensaje en Azurite.' }
  Write-Host "[H12.1] OK: HTTP + Azurite Storage Queue procesaron $($list.items.Count) mensaje(s)."
} finally {
  docker compose -p $project down
  Pop-Location
}
