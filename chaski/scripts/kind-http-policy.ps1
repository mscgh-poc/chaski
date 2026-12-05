function Get-ChaskiHttpFindings {
  param(
    [int]$Status,
    [string]$ContentType,
    [string]$NoSniff,
    [string]$HealthStatus,
    [string]$ExpectedHealth
  )
  if ($Status -ne 200) { 'UNEXPECTED_HTTP_STATUS' }
  if ($ContentType -ine 'application/json') { 'UNEXPECTED_CONTENT_TYPE' }
  if ($NoSniff -ine 'nosniff') { 'NOSNIFF_MISSING_OR_INVALID' }
  if ($ExpectedHealth -and $HealthStatus -cne $ExpectedHealth) { 'HEALTH_PAYLOAD_MISMATCH' }
}
