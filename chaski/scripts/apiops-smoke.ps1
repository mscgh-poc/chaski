$ErrorActionPreference = 'Stop'
$root = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$skeleton = Join-Path $root 'chaski/templates/apiops/skeleton'
$compose = Join-Path $skeleton 'compose.yaml'
$evidence = Join-Path $root 'chaski/evidence/dev-sessions/H12.2'
New-Item -ItemType Directory -Force -Path $evidence | Out-Null
function Check-Container {
  param([string]$Name, [string[]]$Arguments, [int]$ExpectedExit, [string]$ExpectedOutput)
  $oldPreference = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  $output = & docker compose -f $compose run --rm --no-deps @Arguments 2>&1
  $actual = $LASTEXITCODE
  $ErrorActionPreference = $oldPreference
  $output | Out-File -Encoding utf8 (Join-Path $evidence "$Name.log")
  if ($actual -ne $ExpectedExit -or ($ExpectedOutput -and (($output | Out-String) -notmatch $ExpectedOutput))) {
    throw "$Name falló: exit=$actual; revisar evidencia local."
  }
  Write-Output "OK: $Name"
}
Check-Container 'spectral-base' @('spectral','lint','baseline/openapi.json','--ruleset','.spectral.yaml','--fail-severity','warn') 0 ''
Check-Container 'spectral-revision' @('spectral','lint','openapi.json','--ruleset','.spectral.yaml','--fail-severity','warn') 0 ''
Check-Container 'compatible' @('diff','breaking','baseline/openapi.json','openapi.json','--fail-on','WARN') 0 ''
Check-Container 'breaking-rejected' @('diff','breaking','baseline/openapi.json','test/fixtures/breaking.json','--fail-on','WARN') 1 'api-path-removed-without-deprecation'
Check-Container 'invalid-example-rejected' @('spectral','lint','test/fixtures/invalid-example.json','--ruleset','.spectral.yaml','--fail-severity','warn') 1 'oas3-valid-media-example'
Check-Container 'http-version-policy' @('node','node','--test','--test-reporter=tap','test/contract.test.mjs') 0 '# fail 0'
$report = [ordered]@{
  origin = 'REAL_LOCAL'
  scope = 'APIOps reference contract and test fixtures; not product quality-gate'
  utc = [DateTime]::UtcNow.ToString('o')
  checks = @('spectral-base','spectral-revision','compatible','breaking-rejected','invalid-example-rejected','http-version-policy')
  published = $false
  deployed = $false
}
$report | ConvertTo-Json -Depth 4 | Out-File -Encoding utf8 (Join-Path $evidence 'checks.json')
Write-Output 'H12.2: seis comprobaciones locales completas; ninguna publicación ni despliegue.'
