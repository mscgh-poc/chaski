#Requires -Version 7.3
param(
  [switch]$Watch,
  [ValidateRange(1, 3600)][int]$IntervalSeconds = 10,
  [ValidateRange(1, 100)][int]$FailureThreshold = 3,
  [ValidateRange(0, 3600)][int]$WarmupSeconds = 30,
  [ValidateRange(0, 3600)][int]$CooldownSeconds = 60
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
. "$PSScriptRoot/kind-context.ps1"
. "$PSScriptRoot/kind-health-policy.ps1"
$runtime = (Resolve-Path chaski/runtime/gitops).Path
$bare = Join-Path $runtime 'desired.git'
$journal = Join-Path $runtime 'dev-health.json'
$lock = [IO.File]::Open((Join-Path $runtime 'health-monitor.lock'), 'OpenOrCreate', 'ReadWrite', 'None')

function Save-HealthState {
  $state | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath "$journal.tmp" -Encoding utf8NoBOM
  [IO.File]::Move("$journal.tmp", $journal, $true)
}

function Test-DevReadiness {
  try {
    $reply = kubectl @cluster --request-timeout=4s get --raw '/api/v1/namespaces/chaski-dev/services/chaski-h08-smoke/proxy/health/ready' 2>$null |
      ConvertFrom-Json
    return $reply.status -ceq 'ready'
  } catch { return $false }
}

function Invoke-HealthCheck {
  $commit = git --git-dir $bare rev-parse --verify refs/heads/main
  $release = git --git-dir $bare show "${commit}:release.json" | ConvertFrom-Json
  if ($release.namespace -cne 'chaski-dev' -or $release.name -cne 'chaski-h08-smoke' -or
      $release.gate -cne 'PASS' -or $release.origin -cne 'REAL_LOCAL' -or
      $release.digest -cnotmatch '^sha256:[a-f0-9]{64}$') {
    throw 'El estado deseado no es un release dev aprobado.'
  }
  $now = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
  if ($state.commit -cne $commit) {
    $state.commit = $commit
    $state.firstSeen = $now
    $state.failures = 0
    $state.firstFailureAt = $null
  }
  $observed = @(Get-Content (Join-Path $runtime 'observed.jsonl') | ForEach-Object { ConvertFrom-Json $_ })
  $active = $observed | Where-Object { $_.commit -ceq $commit -and $_.state -ceq 'HEALTHY' } | Select-Object -Last 1
  if (-not $active) {
    Save-HealthState
    return [pscustomobject]@{ commit = $commit; status = 'WAITING_FOR_ROLLOUT' }
  }
  $failedDigests = @($state.incidents.Values | ForEach-Object { $_.digest })
  $stable = $observed | Where-Object {
    $_.state -ceq 'HEALTHY' -and $_.commit -cmatch '^[a-f0-9]{40}$' -and
    $_.digest -cne $release.digest -and $_.digest -cnotin $failedDigests
  } | Select-Object -Last 1
  $ready = Test-DevReadiness
  $grace = $now -lt ($state.firstSeen + 1000 * $WarmupSeconds) -or $now -lt $state.cooldownUntil
  $policy = @{
    Ready = $ready; InGracePeriod = $grace; PreviousFailures = $state.failures
    FailureThreshold = $FailureThreshold; HasIncident = $state.incidents.Contains($commit)
    HasStableRelease = $null -ne $stable
  }
  $decision = Get-ChaskiHealthDecision @policy
  $state.failures = $decision.Failures
  if ($state.failures -eq 0) { $state.firstFailureAt = $null }
  elseif (-not $state.firstFailureAt) { $state.firstFailureAt = $now }
  if ($decision.Action -ne 'WAIT') {
    $incident = [ordered]@{
      id = [Guid]::NewGuid().ToString()
      commit = $commit
      digest = $release.digest
      firstFailureAt = $state.firstFailureAt
      detectedAt = $now
      state = 'ESCALATED'
      reason = 'NO_STABLE_RELEASE'
    }
    $state.incidents[$commit] = $incident
    if ($decision.Action -eq 'RESTORE') {
      $incident.state = 'RESTORING'
      $incident.reason = 'READINESS_FAILED'
      $incident.stableCommit = $stable.commit
      $incident.reconcileStartedAt = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
      Save-HealthState
      try {
        & "$PSScriptRoot/kind-restore-dev.ps1" -FailedCommit $commit -StableCommit $stable.commit | Out-Host
        $incident.reconciledAt = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
        if (-not (Test-DevReadiness)) { throw 'HTTP no se recuperó.' }
        $incident.state = 'RECOVERED'
        $incident.recoveredAt = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
      } catch {
        $incident.state = 'ESCALATED'
        $incident.reason = 'RESTORE_UNCONFIRMED'
      }
    }
    $state.cooldownUntil = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() + 1000 * $CooldownSeconds
  }
  Save-HealthState
  return [pscustomobject]@{
    commit = $commit
    ready = $ready
    failures = $state.failures
    incident = $state.incidents[$commit]
  }
}

try {
  $cluster = Get-ChaskiKindArguments -Config admin.yaml
  $state = if (Test-Path -LiteralPath $journal) {
    Get-Content -LiteralPath $journal -Raw | ConvertFrom-Json -AsHashtable
  } else {
    [ordered]@{
      commit = ''; firstSeen = 0; failures = 0; firstFailureAt = $null
      cooldownUntil = 0; incidents = [ordered]@{}
    }
  }
  foreach ($incident in $state.incidents.Values) {
    if ($incident.state -eq 'RESTORING') {
      $incident.state = 'ESCALATED'
      $incident.reason = 'RESTORE_INTERRUPTED'
    }
  }
  do {
    Invoke-HealthCheck | ConvertTo-Json -Depth 8 -Compress
    if ($Watch) { Start-Sleep -Seconds $IntervalSeconds }
  } while ($Watch)
} finally { $lock.Dispose() }
