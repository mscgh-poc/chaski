#Requires -Version 7.3
param(
  [Parameter(Mandatory = $true)][string]$Image,
  [string]$ExpectedDigest = '',
  [string]$OpenApiPath = '/openapi.json',
  [switch]$NegativeFixture
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true

$zapImage = 'ghcr.io/zaproxy/zaproxy@sha256:7840969c7c9fead565bf9734b12f49f6886db90b1d35b1f74d79710bbd081dab'
$runId = [Guid]::NewGuid().ToString('N').Substring(0, 12)
$network = "chaski-dast-$runId"
$targetName = "chaski-dast-target-$runId"
$outDir = (New-Item -ItemType Directory -Force "chaski/evidence/dev-sessions/H09-dast/$runId").FullName

$inspectedId = (docker image inspect $Image --format '{{.Id}}').Trim()
if ($ExpectedDigest -and $inspectedId -cne $ExpectedDigest) {
  throw "El digest de imagen ($inspectedId) no coincide con el esperado ($ExpectedDigest)."
}

try {
  # Red interna sin salida a internet (allowlist estricta solo hacia el contenedor objetivo)
  docker network create --internal $network | Out-Null

  if ($NegativeFixture) {
    # Fixture negativa controlada: servidor HTTP sin X-Content-Type-Options ni cabeceras de seguridad
    docker run -d --name $targetName --network $network --network-alias target `
      --read-only --cap-drop ALL --user 1000:1000 `
      $Image node -e "require('http').createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end('<html><body>insecure</body></html>');}).listen(8080,'0.0.0.0')" | Out-Null
  } else {
    docker run -d --name $targetName --network $network --network-alias target `
      --read-only --cap-drop ALL --tmpfs /tmp:rw,noexec,nosuid,size=32m `
      -e PORT=8080 -e HOST=0.0.0.0 $Image | Out-Null
  }

  Start-Sleep -Seconds 2
  $running = (docker inspect $targetName --format '{{.State.Running}}').Trim()
  if ($running -cne 'true') {
    throw "El contenedor objetivo de DAST no quedó en ejecución."
  }

  # 1. ZAP Baseline (pasivo) contra http://target:8080
  $PSNativeCommandUseErrorActionPreference = $false
  docker run --rm --network $network `
    -v "${outDir}:/zap/wrk:rw" `
    $zapImage zap-baseline.py -t http://target:8080 -J baseline.json -I 2>&1 | Out-File -FilePath (Join-Path $outDir 'baseline.log') -Encoding utf8
  $baselineExit = $LASTEXITCODE

  # 2. ZAP API Scan (activo) si no es fixture negativa y hay OpenAPI
  $scanTypes = @('baseline')
  $apiExit = 0
  if (-not $NegativeFixture) {
    docker run --rm --network $network `
      -v "${outDir}:/zap/wrk:rw" `
      $zapImage zap-api-scan.py -t "http://target:8080$OpenApiPath" -f openapi -J api.json -I 2>&1 | Out-File -FilePath (Join-Path $outDir 'api.log') -Encoding utf8
    $apiExit = $LASTEXITCODE
    if (Test-Path (Join-Path $outDir 'api.json')) {
      $scanTypes += 'api'
    }
  }
  $PSNativeCommandUseErrorActionPreference = $true

  function Get-ZapCounts([string]$JsonFile) {
    if (-not (Test-Path $JsonFile)) { return @{ high = 0; medium = 0; low = 0; info = 0; alerts = @() } }
    $doc = Get-Content -LiteralPath $JsonFile -Raw | ConvertFrom-Json
    $high = 0; $medium = 0; $low = 0; $info = 0; $alerts = @()
    foreach ($site in @($doc.site)) {
      foreach ($alert in @($site.alerts)) {
        $rc = [int]$alert.riskcode
        if ($rc -ge 3) { $high++ }
        elseif ($rc -eq 2) { $medium++ }
        elseif ($rc -eq 1) { $low++ }
        else { $info++ }
        $alerts += [ordered]@{
          pluginid = $alert.pluginid
          name = $alert.name
          riskcode = $rc
          riskdesc = $alert.riskdesc
          count = $alert.count
        }
      }
    }
    return @{ high = $high; medium = $medium; low = $low; info = $info; alerts = $alerts }
  }

  $baseStats = Get-ZapCounts (Join-Path $outDir 'baseline.json')
  $apiStats = Get-ZapCounts (Join-Path $outDir 'api.json')

  $highTotal = $baseStats.high + $apiStats.high
  $mediumTotal = $baseStats.medium + $apiStats.medium
  $lowTotal = $baseStats.low + $apiStats.low
  $infoTotal = $baseStats.info + $apiStats.info

  $baselineFileExists = Test-Path (Join-Path $outDir 'baseline.json')
  $decision = if (-not $baselineFileExists) {
    'ERROR'
  } elseif ($highTotal -gt 0 -or ($NegativeFixture -and ($mediumTotal -gt 0 -or $lowTotal -gt 0))) {
    'FAIL'
  } else {
    'PASS'
  }

  $summary = [ordered]@{
    origin = 'REAL_LOCAL'
    scanner = 'owasp-zap'
    scannerImage = $zapImage
    runId = $runId
    targetImage = $Image
    imageDigest = $inspectedId
    negativeFixture = [bool]$NegativeFixture
    allowlistTarget = 'http://target:8080'
    networkIsolated = $true
    scanTypes = $scanTypes
    baselineExitCode = $baselineExit
    apiExitCode = $apiExit
    decision = $decision
    counts = [ordered]@{
      high = $highTotal
      medium = $mediumTotal
      low = $lowTotal
      info = $infoTotal
    }
    alerts = @($baseStats.alerts + $apiStats.alerts)
    checkedAt = [DateTimeOffset]::UtcNow.ToString('o')
  }

  $reportPath = Join-Path $outDir 'dast-summary.json'
  $summary | ConvertTo-Json -Depth 10 | Set-Content -LiteralPath $reportPath -Encoding utf8NoBOM
  $reportHash = (Get-FileHash -LiteralPath $reportPath -Algorithm SHA256).Hash.ToLowerInvariant()

  [ordered]@{
    reportPath = $reportPath
    reportSha256 = $reportHash
    imageDigest = $inspectedId
    decision = $decision
    scanTypes = $scanTypes
    counts = $summary.counts
  } | ConvertTo-Json -Depth 6 -Compress
} finally {
  $PSNativeCommandUseErrorActionPreference = $false
  docker rm -f $targetName 2>$null | Out-Null
  docker network rm $network 2>$null | Out-Null
}
