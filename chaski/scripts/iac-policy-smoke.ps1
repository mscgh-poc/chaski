# H11.3: Validación real IaC con Conftest/OPA en contenedor efímero sin red.
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$policyDir = Join-Path $root 'chaski/policies/iac'
$conftestImage = 'openpolicyagent/conftest:v0.56.0'

Write-Host '[H11.3] Validando manifiesto sano con Conftest/OPA...'
docker run --rm --network none -v "${policyDir}:/work:ro" $conftestImage test /work/fixtures/valid-deployment.yaml -p /work/workload.rego
if ($LASTEXITCODE -ne 0) { throw 'El manifiesto sano fue rechazado inesperadamente.' }

Write-Host '[H11.3] Validando rechazo de manifiesto inseguro...'
docker run --rm --network none -v "${policyDir}:/work:ro" $conftestImage test /work/fixtures/insecure-deployment.yaml -p /work/workload.rego
if ($LASTEXITCODE -eq 0) { throw 'El manifiesto inseguro fue aceptado inesperadamente.' }

Write-Host '[H11.3] OK: Conftest/OPA acepta manifiesto sano y bloquea manifiesto inseguro.'
