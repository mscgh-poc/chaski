# H12.1: Smoke real Function HTTP + Storage Queue con Azurite en Docker.
$ErrorActionPreference = 'Stop'
$skeleton = (Resolve-Path (Join-Path $PSScriptRoot '../templates/function/skeleton')).Path

Push-Location $skeleton
try {
  docker compose up -d
  Start-Sleep -Seconds 3
  $health = Invoke-RestMethod http://127.0.0.1:7071/api/health
  if ($health.status -ne 'ok') { throw 'Health check falló' }
  $enq = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:7071/api/enqueue -ContentType 'application/json' -Body '{"event":"h12.azurite.smoke"}'
  if ($enq.mode -ne 'azurite') { throw 'No se encoló en Azurite real' }
  $poll = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:7071/api/poll
  if ($poll.processed -lt 1) { throw 'El mensaje en Azurite no fue procesado' }
  $list = Invoke-RestMethod http://127.0.0.1:7071/api/processed
  Write-Host "[H12.1] OK: HTTP + Azurite Storage Queue procesaron $($list.items.Count) mensaje(s)."
} finally {
  docker compose down
  Pop-Location
}
