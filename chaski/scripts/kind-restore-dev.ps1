#Requires -Version 7.3
param(
  [Parameter(Mandatory)][ValidatePattern('^[a-f0-9]{40}$')][string]$FailedCommit,
  [Parameter(Mandatory)][ValidatePattern('^[a-f0-9]{40}$')][string]$StableCommit
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$state = 'chaski/runtime/gitops'
$observations = Get-Content "$state/observed.jsonl" | ForEach-Object { ConvertFrom-Json $_ }
if (-not ($observations | Where-Object { $_.commit -ceq $StableCommit -and $_.state -ceq 'HEALTHY' })) {
  throw 'No existe observación saludable del commit anterior.'
}
$bare = (Resolve-Path "$state/desired.git").Path
git --git-dir $bare merge-base --is-ancestor $StableCommit $FailedCommit
$release = git --git-dir $bare show "${StableCommit}:release.json" | ConvertFrom-Json -AsHashtable
$manifest = git --git-dir $bare show "${StableCommit}:workload.yaml"
$restored = & "$PSScriptRoot/kind-publish-desired.ps1" -Release $release -Manifest $manifest -ExpectedHead $FailedCommit
& "$PSScriptRoot/kind-reconcile.ps1" -ExpectedCommit $restored
