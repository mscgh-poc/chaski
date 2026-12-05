#Requires -Version 7.3
param(
  [Parameter(Mandatory)][string]$Archive,
  [Parameter(Mandatory)][string]$Receipt,
  [Parameter(Mandatory)][ValidatePattern('^chaski-local/chaski-demo-[a-z0-9-]+:[a-f0-9]{12}$')][string]$Image,
  [ValidateSet('kind-chaski-lab')][string]$Context = 'kind-chaski-lab',
  [switch]$PublishDesiredState
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true

node chaski/scripts/verify-evidence.mjs zip $Archive $Receipt
$manifest = (Get-Content -LiteralPath $Receipt -Raw | ConvertFrom-Json).manifest
$zip = [IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $Archive).Path)
try {
  $reader = [IO.StreamReader]::new($zip.GetEntry('report.json').Open())
  try { $report = $reader.ReadToEnd() | ConvertFrom-Json }
  finally { $reader.Dispose() }
} finally { $zip.Dispose() }

$digest = $report.runnerResult.image.digest
if ($manifest.origin -cne 'REAL_LOCAL' -or $report.origin -cne 'REAL_LOCAL' -or
    $report.decision -cne 'PASS' -or $report.outcome -cne 'SUCCEEDED' -or
    $report.runId -cne $manifest.runId -or $report.headSha -cne $manifest.commitSha -or
    $report.runnerResult.checkout.sha -cne $manifest.commitSha -or
    $manifest.commitSha -cnotmatch '^[a-f0-9]{40}$' -or $digest -cnotmatch '^sha256:[a-f0-9]{64}$') {
  throw 'Se requiere un pipeline REAL_LOCAL aprobado para el SHA y la imagen del recibo.'
}

$imageInfo = docker image inspect $Image | ConvertFrom-Json
if ($imageInfo.Id -cne $digest -or $imageInfo.Config.Labels.'org.opencontainers.image.revision' -cne $manifest.commitSha) {
  throw 'El ID o el SHA de la imagen local no coincide con la evidencia.'
}

. "$PSScriptRoot/kind-context.ps1"
$cluster = Get-ChaskiKindArguments -Config admin.yaml -Context $Context
$node = 'chaski-lab-control-plane'
if ($PublishDesiredState) {
  node chaski/scripts/hold-gitops-evidence.mjs $Receipt
}

$tag = $digest.Substring(7)
$runtimeImage = "chaski-local/verified:$tag"
docker image tag $Image $runtimeImage
& ./chaski/runtime/kind/kind.exe load docker-image $runtimeImage --name chaski-lab
$imported = docker exec $node crictl inspecti $runtimeImage | ConvertFrom-Json
$configDigest = $digest
$manifestDigest = $null
if ($imported.status.id -cne $digest) {
  $ref = "docker.io/$runtimeImage"
  $rows = @(docker exec $node ctr -n k8s.io images ls "name==$ref" | Select-Object -Skip 1)
  if ($rows.Count -ne 1 -or ($rows[0] -split '\s+')[2] -cne $digest) {
    throw 'Containerd importó un descriptor distinto.'
  }
  $descriptor = docker exec $node ctr -n k8s.io content get $digest | ConvertFrom-Json
  if ($descriptor.manifests) {
    $platform = @($descriptor.manifests | Where-Object {
      $_.platform.os -ceq $imageInfo.Os -and $_.platform.architecture -ceq $imageInfo.Architecture
    })
    if ($platform.Count -ne 1) { throw 'La plataforma del índice es ambigua.' }
    $manifestDigest = $platform[0].digest
    $descriptor = docker exec $node ctr -n k8s.io content get $manifestDigest | ConvertFrom-Json
  } else { $manifestDigest = $digest }
  $configDigest = $descriptor.config.digest
  if ($configDigest -cne $imported.status.id) { throw 'La configuración importada no coincide con el descriptor aprobado.' }
}

kubectl @cluster apply -f chaski/infra/kind/reconciler.yaml
$reconciler = @($cluster) + @('--as', 'system:serviceaccount:chaski-dev:chaski-reconciler')
if ((kubectl @reconciler auth can-i patch deployments -n chaski-dev) -ne 'yes') {
  throw 'El reconciliador requiere patch deployments en dev.'
}
$PSNativeCommandUseErrorActionPreference = $false
try {
  $qa = kubectl @reconciler auth can-i patch deployments -n chaski-qa
  $secrets = kubectl @reconciler auth can-i get secrets -n chaski-dev
} finally { $PSNativeCommandUseErrorActionPreference = $true }
if ($qa -ne 'no' -or $secrets -ne 'no') { throw 'RBAC fuera del alcance de dev.' }

$chart = (Resolve-Path chaski/templates/microservice/skeleton/helm).Path
$helm = @('template', 'chaski-h08-smoke', '/chart', '--namespace', 'chaski-dev',
  '--set-string', 'image.repository=chaski-local/verified', '--set-string', "image.tag=$tag",
  '--set', 'image.pullPolicy=Never', '--set-string', 'credentialsSecret=')
$helmImage = 'alpine/helm:3.19.0@sha256:aef9b56f64e866207d9591d0abd8f6d767b36aadd12edf68f8a719716d9d29c9'
$rendered = docker run --rm --network none -v "${chart}:/chart:ro" $helmImage @helm
if ($PublishDesiredState) {
  $release = [ordered]@{
    namespace = 'chaski-dev'
    name = 'chaski-h08-smoke'
    sha = $manifest.commitSha
    image = $runtimeImage
    digest = $digest
    configDigest = $configDigest
    manifestDigest = $manifestDigest
    gate = 'PASS'
    origin = 'REAL_LOCAL'
    policyDigest = $report.policyDigest
    evidenceRun = $manifest.runId
    evidenceManifestHash = (Get-Content -LiteralPath $Receipt -Raw | ConvertFrom-Json).manifestHash
  }
  & "$PSScriptRoot/kind-publish-desired.ps1" -Release $release -Manifest $rendered
  return
}
$rendered | kubectl @reconciler -n chaski-dev apply -f -
kubectl @reconciler -n chaski-dev rollout status deployment/chaski-h08-smoke --timeout=120s
$pods = kubectl @reconciler -n chaski-dev get pods -l app.kubernetes.io/instance=chaski-h08-smoke -o json | ConvertFrom-Json
$running = @($pods.items | Where-Object { $_.status.containerStatuses.ready -eq $true })
if ($running.Count -ne 1) { throw 'Se esperaba un único pod listo.' }
$imageId = $running[0].status.containerStatuses[0].imageID -replace '^\w[\w-]*://', ''
if ($imageId -cne $configDigest -and $imageId -cne $manifestDigest -and $imageId -cnotin $imported.status.repoDigests) {
  throw 'El pod arrancó con una imagen distinta de la importada.'
}

Write-Output "H08.1: SHA $($manifest.commitSha), digest aprobado $digest, configuración $configDigest, imageID $imageId"
kubectl @cluster -n chaski-dev get service chaski-h08-smoke
$ready = kubectl @cluster get --raw '/api/v1/namespaces/chaski-dev/services/chaski-h08-smoke/proxy/health/ready' | ConvertFrom-Json
if ($ready.status -cne 'ready') { throw 'El servicio no confirmó readiness por HTTP.' }
Write-Output 'HTTP /health/ready: ready'
