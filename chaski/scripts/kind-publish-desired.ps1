#Requires -Version 7.3
param(
  [Parameter(Mandatory)][System.Collections.IDictionary]$Release,
  [Parameter(Mandatory)][string[]]$Manifest,
  [ValidatePattern('^[a-f0-9]{40}$')][string]$ExpectedHead
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$runtime = (New-Item -ItemType Directory -Force chaski/runtime/gitops).FullName
$bare = Join-Path $runtime 'desired.git'
$work = Join-Path $runtime 'desired-work'
$lock = [IO.File]::Open((Join-Path $runtime 'publisher.lock'), 'OpenOrCreate', 'ReadWrite', 'None')
try {
  if (-not (Test-Path -LiteralPath $bare)) {
    git init --bare --initial-branch=main $bare | Out-Host
  }
  if (-not (Test-Path -LiteralPath $work)) {
    git clone $bare $work | Out-Host
  }
  if ((git -C $work remote get-url origin) -cne $bare -or (git -C $work branch --show-current) -cne 'main') {
    throw 'La copia de trabajo no corresponde al GitOps local.'
  }
  if (git -C $work status --porcelain) { throw 'El checkout de estado deseado contiene cambios locales.' }
  if (git ls-remote $bare refs/heads/main) {
    git -C $work fetch origin main
    git -C $work merge --ff-only FETCH_HEAD | Out-Host
  }
  if ($ExpectedHead -and (git -C $work rev-parse HEAD) -cne $ExpectedHead) {
    throw 'El estado deseado cambió durante el despliegue.'
  }

  $Manifest | Set-Content -LiteralPath (Join-Path $work 'workload.yaml') -Encoding utf8NoBOM
  git -C $work add -- workload.yaml
  $Release.manifestBlob = (git -C $work rev-parse ':workload.yaml').Trim()
  $Release | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $work 'release.json') -Encoding utf8NoBOM
  git -C $work add -- release.json
  if (git -C $work status --porcelain) {
    git -C $work commit -m "deploy(dev): $($Release.sha)" | Out-Host
  }
  git -C $work push origin HEAD:refs/heads/main | Out-Host
  git -C $work rev-parse HEAD
} finally { $lock.Dispose() }
