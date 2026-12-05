#Requires -Version 7.3
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/kind-health-policy.ps1"

$cases = @(
  @{ Ready = $true; Grace = $false; Failures = 2; Incident = $false; Stable = $true; Expected = 'WAIT'; Count = 0 }
  @{ Ready = $false; Grace = $true; Failures = 2; Incident = $false; Stable = $true; Expected = 'WAIT'; Count = 0 }
  @{ Ready = $false; Grace = $false; Failures = 1; Incident = $false; Stable = $true; Expected = 'WAIT'; Count = 2 }
  @{ Ready = $false; Grace = $false; Failures = 2; Incident = $false; Stable = $true; Expected = 'RESTORE'; Count = 3 }
  @{ Ready = $false; Grace = $false; Failures = 2; Incident = $false; Stable = $false; Expected = 'ESCALATE'; Count = 3 }
  @{ Ready = $false; Grace = $false; Failures = 3; Incident = $true; Stable = $true; Expected = 'WAIT'; Count = 3 }
)
foreach ($case in $cases) {
  $arguments = @{
    Ready = $case.Ready; InGracePeriod = $case.Grace; PreviousFailures = $case.Failures
    FailureThreshold = 3; HasIncident = $case.Incident; HasStableRelease = $case.Stable
  }
  $result = Get-ChaskiHealthDecision @arguments
  if ($result.Action -cne $case.Expected -or $result.Failures -ne $case.Count) {
    throw "Resultado inesperado para $($case | ConvertTo-Json -Compress)."
  }
}
Write-Output "Política de salud: $($cases.Count) casos aprobados."
