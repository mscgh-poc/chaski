#Requires -Version 7.3
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/kind-http-policy.ps1"

$checks = @(
  @{ Input = @{ Status = 200; ContentType = 'application/json'; NoSniff = 'nosniff'; HealthStatus = 'ready'; ExpectedHealth = 'ready' }; Expected = @() }
  @{ Input = @{ Status = 200; ContentType = 'application/json'; ExpectedHealth = '' }; Expected = @('NOSNIFF_MISSING_OR_INVALID') }
  @{ Input = @{ Status = 302; ContentType = 'text/html'; NoSniff = 'nosniff' }; Expected = @('UNEXPECTED_HTTP_STATUS', 'UNEXPECTED_CONTENT_TYPE') }
  @{ Input = @{ Status = 200; ContentType = 'application/json'; NoSniff = 'nosniff'; HealthStatus = 'down'; ExpectedHealth = 'ready' }; Expected = @('HEALTH_PAYLOAD_MISMATCH') }
)
foreach ($check in $checks) {
  $inputs = $check.Input
  $actual = @(Get-ChaskiHttpFindings @inputs)
  if (($actual -join ',') -cne ($check.Expected -join ',')) {
    throw "Hallazgos inesperados: $actual"
  }
}
Write-Output "Política HTTP: $($checks.Count) casos aprobados."
