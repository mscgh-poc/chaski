#Requires -Version 7.3
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
. "$PSScriptRoot/kind-context.ps1"
. "$PSScriptRoot/kind-http-policy.ps1"

$cluster = Get-ChaskiKindArguments -Config admin.yaml
$namespace = 'chaski-dev'
$gitops = (Resolve-Path chaski/runtime/gitops).Path
$bare = Join-Path $gitops 'desired.git'
$commit = git --git-dir $bare rev-parse --verify refs/heads/main
$release = git --git-dir $bare show "${commit}:release.json" | ConvertFrom-Json
if ($release.origin -cne 'REAL_LOCAL' -or $release.gate -cne 'PASS' -or
    $release.namespace -cne $namespace -or $release.name -cne 'chaski-h08-smoke' -or
    $release.sha -cnotmatch '^[a-f0-9]{40}$' -or $release.digest -cnotmatch '^sha256:[a-f0-9]{64}$') {
  throw 'No se encontró un release dev REAL_LOCAL aprobado.'
}
$observed = Get-Content (Join-Path $gitops 'observed.jsonl') | ForEach-Object { ConvertFrom-Json $_ } |
  Where-Object { $_.commit -ceq $commit -and $_.sha -ceq $release.sha -and
    $_.digest -ceq $release.digest -and $_.state -ceq 'HEALTHY' } | Select-Object -Last 1
if (-not $observed) { throw 'El release todavía no se ha confirmado en kind.' }

function Get-ReadyDevPod {
  $pods = kubectl @cluster -n $namespace get pods -l "app.kubernetes.io/instance=$($release.name)" -o json | ConvertFrom-Json
  $ready = @($pods.items | Where-Object {
    -not $_.metadata.deletionTimestamp -and $_.status.containerStatuses.ready -eq $true
  })
  if ($ready.Count -ne 1) { throw 'Se esperaba un único pod listo para la revisión HTTP.' }
  $pod = $ready[0]
  $imageId = $pod.status.containerStatuses[0].imageID -replace '^\w[\w-]*://', ''
  if ($pod.spec.containers[0].image -cne $release.image -or
      $imageId -cnotin @($release.configDigest, $release.manifestDigest)) {
    throw 'La imagen activa no coincide con el release aprobado.'
  }
  return $pod
}

$pod = Get-ReadyDevPod
$process = [Diagnostics.Process]::new()
$process.StartInfo.FileName = (Get-Command kubectl).Source
$process.StartInfo.UseShellExecute = $false
$process.StartInfo.CreateNoWindow = $true
$process.StartInfo.RedirectStandardOutput = $true
$process.StartInfo.RedirectStandardError = $true
foreach ($argument in ($cluster + @('-n', $namespace, 'port-forward', '--address', '127.0.0.1', "pod/$($pod.metadata.name)", ':8080'))) {
  $process.StartInfo.ArgumentList.Add($argument)
}
$handler = [Net.Http.HttpClientHandler]::new()
$handler.AllowAutoRedirect = $false
$handler.UseProxy = $false
$client = [Net.Http.HttpClient]::new($handler)
$client.Timeout = [TimeSpan]::FromSeconds(5)
$started = $false
try {
  $started = $process.Start()
  if (-not $started) { throw 'No se pudo iniciar el port-forward.' }
  [void]$process.StandardError.ReadToEndAsync()
  $line = $process.StandardOutput.ReadLineAsync().WaitAsync([TimeSpan]::FromSeconds(12)).GetAwaiter().GetResult()
  if ($line -cnotmatch '^Forwarding from 127\.0\.0\.1:(\d+) -> 8080$') {
    throw 'El port-forward no confirmó el destino local esperado.'
  }
  $port = $Matches[1]
  $checks = foreach ($endpoint in @(
    @{ Route = '/health/live'; Health = 'ok' },
    @{ Route = '/health/ready'; Health = 'ready' },
    @{ Route = '/items'; Health = '' }
  )) {
    $response = $client.GetAsync("http://127.0.0.1:${port}$($endpoint.Route)", [Net.Http.HttpCompletionOption]::ResponseHeadersRead).GetAwaiter().GetResult()
    try {
      $health = ''
      if ($endpoint.Health -and [int]$response.StatusCode -eq 200 -and
          $response.Content.Headers.ContentType.MediaType -ieq 'application/json') {
        $null = $response.Content.LoadIntoBufferAsync(4096).WaitAsync([TimeSpan]::FromSeconds(5)).GetAwaiter().GetResult()
        $health = ($response.Content.ReadAsStringAsync().GetAwaiter().GetResult() | ConvertFrom-Json).status
      }
      $nosniff = if ($response.Headers.Contains('X-Content-Type-Options')) {
        $response.Headers.GetValues('X-Content-Type-Options') -join ','
      }
      $findings = @(Get-ChaskiHttpFindings -Status ([int]$response.StatusCode) -ContentType $response.Content.Headers.ContentType.MediaType -NoSniff $nosniff -HealthStatus $health -ExpectedHealth $endpoint.Health)
      [ordered]@{ route = $endpoint.Route; status = [int]$response.StatusCode; findings = $findings }
    } finally { $response.Dispose() }
  }
  if ((git --git-dir $bare rev-parse --verify refs/heads/main) -cne $commit -or
      (Get-ReadyDevPod).metadata.uid -cne $pod.metadata.uid) {
    throw 'El release o el pod cambió durante la revisión HTTP.'
  }
  $report = [ordered]@{
    scope = 'READ_ONLY_HTTP_BASELINE'
    origin = 'REAL_LOCAL'
    repositoryCommit = $release.sha
    imageDigest = $release.digest
    desiredStateCommit = $commit
    evidenceRun = $release.evidenceRun
    checkedAt = [DateTimeOffset]::UtcNow.ToString('o')
    result = if (@($checks | Where-Object { $_.findings.Count -gt 0 }).Count) { 'FINDINGS' } else { 'CHECKS_CLEAR' }
    promotionEligible = $false
    checks = @($checks)
  }
  $directory = (New-Item -ItemType Directory -Force chaski/evidence/dev-sessions/H09-http).FullName
  $reportPath = Join-Path $directory "$commit-$([Guid]::NewGuid()).json"
  $report | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $reportPath -Encoding utf8NoBOM
  $report | ConvertTo-Json -Depth 8 -Compress
  Get-FileHash -LiteralPath $reportPath -Algorithm SHA256 | Select-Object Hash, Path
} finally {
  $client.Dispose()
  if ($started -and -not $process.HasExited) {
    $process.Kill()
    $process.WaitForExit(5000) | Out-Null
  }
  $process.Dispose()
}
