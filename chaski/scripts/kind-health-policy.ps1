function Get-ChaskiHealthDecision {
  param(
    [bool]$Ready,
    [bool]$InGracePeriod,
    [int]$PreviousFailures,
    [int]$FailureThreshold,
    [bool]$HasIncident,
    [bool]$HasStableRelease
  )
  if ($Ready -or $InGracePeriod) {
    return @{ Failures = 0; Action = 'WAIT' }
  }
  if ($HasIncident) {
    return @{ Failures = $PreviousFailures; Action = 'WAIT' }
  }
  $failures = $PreviousFailures + 1
  $action = if ($failures -lt $FailureThreshold) { 'WAIT' }
    elseif ($HasStableRelease) { 'RESTORE' }
    else { 'ESCALATE' }
  return @{ Failures = $failures; Action = $action }
}
