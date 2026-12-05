#Requires -Version 7.3
param(
  [switch]$Watch,
  [ValidatePattern('^[a-f0-9]{40}$')][string]$ExpectedCommit
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
. "$PSScriptRoot/kind-context.ps1"
$bare = (Resolve-Path chaski/runtime/gitops/desired.git).Path
$log = Join-Path (Split-Path $bare) 'observed.jsonl'
if (-not (Get-Command diff.exe -ErrorAction SilentlyContinue)) {
  $gitRoot = Split-Path (Split-Path (Get-Command git.exe).Source)
  $gitTools = Join-Path $gitRoot 'usr/bin'
  if (-not (Test-Path -LiteralPath (Join-Path $gitTools 'diff.exe'))) {
    throw 'Se requiere diff.exe. Git for Windows lo incluye en usr/bin.'
  }
}

function Invoke-Reconciliation {
  $cluster = Get-ChaskiKindArguments -Config reconciler.json
  $dev = @($cluster) + @('--namespace', 'chaski-dev')
  $commit = git --git-dir $bare rev-parse --verify refs/heads/main
  if ($ExpectedCommit -and $ExpectedCommit -cne $commit) {
    throw 'El commit solicitado ya no es el estado deseado.'
  }
  $release = git --git-dir $bare show "${commit}:release.json" | ConvertFrom-Json
  $blob = git --git-dir $bare rev-parse "${commit}:workload.yaml"
  if ($release.namespace -cne 'chaski-dev' -or $release.name -cne 'chaski-h08-smoke' -or
      $release.origin -cne 'REAL_LOCAL' -or $release.gate -cne 'PASS' -or
      $release.sha -cnotmatch '^[a-f0-9]{40}$' -or $release.digest -cnotmatch '^sha256:[a-f0-9]{64}$' -or
      $release.configDigest -cnotmatch '^sha256:[a-f0-9]{64}$' -or
      $release.evidenceRun -cnotmatch '^[a-f0-9-]{36}$' -or
      $release.evidenceManifestHash -cnotmatch '^[a-f0-9]{64}$' -or
      $release.policyDigest -cnotmatch '^[a-f0-9]{64}$' -or $release.manifestBlob -cne $blob -or
      $release.image -cne "chaski-local/verified:$($release.digest.Substring(7))") {
    throw 'Commit GitOps sin un release dev REAL_LOCAL aprobado.'
  }

  $manifest = git --git-dir $bare show "${commit}:workload.yaml"
  $previousPath = $env:Path
  if ($gitTools) { $env:Path = "$gitTools;$env:Path" }
  $PSNativeCommandUseErrorActionPreference = $false
  try {
    $null = $manifest | kubectl @dev diff --server-side --field-manager=chaski-gitops --force-conflicts -f -
    $diff = $LASTEXITCODE
  } finally {
    $env:Path = $previousPath
    $PSNativeCommandUseErrorActionPreference = $true
  }
  if ($diff -notin @(0, 1)) { throw "No se pudo comparar el commit $commit con el clúster." }
  if ($diff -eq 1) {
    $manifest | kubectl @dev apply --server-side --field-manager=chaski-gitops --force-conflicts -f - | Out-Host
  }
  kubectl @dev rollout status "deployment/$($release.name)" --timeout=120s | Out-Host
  $pods = kubectl @dev get pods -l "app.kubernetes.io/instance=$($release.name)" -o json | ConvertFrom-Json
  $active = @($pods.items | Where-Object {
    -not $_.metadata.deletionTimestamp -and $_.status.containerStatuses.ready -eq $true
  })
  if ($active.Count -ne 1) { throw 'Se esperaba un único pod listo.' }
  $imageId = $active[0].status.containerStatuses[0].imageID -replace '^\w[\w-]*://', ''
  if ($active[0].spec.containers[0].image -cne $release.image -or
      $imageId -cnotin @($release.configDigest, $release.manifestDigest)) {
    throw 'El pod listo no corresponde al digest del release.'
  }

  $record = [ordered]@{
    observedAt = [DateTime]::UtcNow.ToString('o')
    commit = $commit
    sha = $release.sha
    digest = $release.digest
    evidenceRun = $release.evidenceRun
    changed = $diff -eq 1
    state = 'HEALTHY'
  }
  $record | ConvertTo-Json -Compress | Tee-Object -FilePath $log -Append
}

do {
  try { Invoke-Reconciliation }
  catch {
    if (-not $Watch) { throw }
    Write-Warning $_.Exception.Message
  }
  if ($Watch) { Start-Sleep -Seconds 15 }
} while ($Watch)
