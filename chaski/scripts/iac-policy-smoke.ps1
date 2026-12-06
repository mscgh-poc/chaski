# H11.3: Validación real IaC con Conftest/OPA en contenedor efímero sin red.
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$policyDir = Join-Path $root 'chaski/policies/iac'
$runtimeDir = Join-Path $root 'chaski/runtime/iac-smoke'
New-Item -ItemType Directory -Force -Path $runtimeDir | Out-Null
$conftestImage = 'openpolicyagent/conftest:v0.56.0'

Write-Host '[H11.3] Validando manifiesto sano con Conftest/OPA...'
docker run --rm --network none -v "${policyDir}:/work:ro" $conftestImage test /work/fixtures/valid-deployment.yaml -p /work/workload.rego
if ($LASTEXITCODE -ne 0) { throw 'El manifiesto sano fue rechazado inesperadamente.' }

# Fixture negativo efímero en runtime ignorado por Git
$insecureYaml = @"
apiVersion: apps/v1
kind: Deployment
metadata:
  name: chaski-demo-insecure
  namespace: default
spec:
  replicas: 1
  template:
    spec:
      hostNetwork: true
      volumes:
        - name: rootfs
          hostPath:
            path: /
      containers:
        - name: app
          image: node:latest
          securityContext:
            privileged: true
"@
Set-Content (Join-Path $runtimeDir 'insecure-deployment.yaml') $insecureYaml -Encoding utf8

Write-Host '[H11.3] Validando rechazo de manifiesto inseguro...'
$oldPref = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
$result = docker run --rm --network none -v "${policyDir}:/policy:ro" -v "${runtimeDir}:/runtime:ro" $conftestImage test /runtime/insecure-deployment.yaml -p /policy/workload.rego --output json 2>$null
$actualExit = $LASTEXITCODE
$ErrorActionPreference = $oldPref
if ($actualExit -ne 1) { throw 'Se esperaba un rechazo de política de Conftest.' }
$messages = ($result | ConvertFrom-Json).failures.msg
foreach ($expected in 'hostNetwork','hostPath','privileged','allowPrivilegeEscalation') {
  if (-not ($messages -match $expected)) { throw "Falta el rechazo esperado: $expected" }
}

Write-Host '[H11.3] OK: Conftest/OPA acepta manifiesto sano y bloquea manifiesto inseguro.'
exit 0
