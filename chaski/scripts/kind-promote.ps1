#Requires -Version 7.3
param(
  [Parameter(Mandatory = $true)][ValidateSet('qa', 'prod-local')][string]$TargetEnv,
  [Parameter(Mandatory = $true)][string]$Image,
  [Parameter(Mandatory = $true)][string]$Sha,
  [Parameter(Mandatory = $true)][string]$Digest,
  [Parameter(Mandatory = $true)][string]$ConfigDigest,
  [string]$ReleaseName = 'chaski-h09-workload'
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
. "$PSScriptRoot/kind-context.ps1"

$namespace = if ($TargetEnv -eq 'qa') { 'chaski-qa' } else { 'chaski-prod-local' }
$cluster = Get-ChaskiKindArguments -Config admin.yaml

# Verificar digest exacto sin reconstruir imagen
$inspectedId = (docker image inspect $Image --format '{{.Id}}').Trim()
if ($inspectedId -cne $Digest) {
  throw "Digest de imagen ($inspectedId) no coincide con el aprobado ($Digest)."
}
$shortDigest = $Digest.Substring(7, 12)
$verifiedTag = "chaski-local/promoted:${TargetEnv}-${shortDigest}"
docker tag $Image $verifiedTag
& chaski/runtime/kind/kind.exe load docker-image $verifiedTag --name chaski-lab

# Registrar estado deseado en Git bare local
$gitops = (Resolve-Path chaski/runtime/gitops).Path
$bare = Join-Path $gitops 'desired.git'
$work = Join-Path $gitops "work-promote-$TargetEnv"
if (Test-Path $work) { Remove-Item -Recurse -Force $work }
git clone $bare $work | Out-Null

$envDir = New-Item -ItemType Directory -Force (Join-Path $work $TargetEnv)
$manifestYaml = @"
apiVersion: apps/v1
kind: Deployment
metadata:
  name: $ReleaseName
  namespace: $namespace
  labels:
    app.kubernetes.io/instance: $ReleaseName
    chaski.io/env: $TargetEnv
    chaski.io/sha: "$Sha"
spec:
  replicas: 1
  selector:
    matchLabels:
      app.kubernetes.io/instance: $ReleaseName
  template:
    metadata:
      labels:
        app.kubernetes.io/instance: $ReleaseName
        chaski.io/env: $TargetEnv
      annotations:
        chaski.io/digest: "$Digest"
        chaski.io/config-digest: "$ConfigDigest"
    spec:
      automountServiceAccountToken: false
      securityContext:
        runAsNonRoot: true
        runAsUser: 1000
      containers:
        - name: app
          image: $verifiedTag
          imagePullPolicy: Never
          ports:
            - containerPort: 8080
          env:
            - name: PORT
              value: "8080"
            - name: HOST
              value: "0.0.0.0"
          readinessProbe:
            httpGet:
              path: /health/ready
              port: 8080
            initialDelaySeconds: 2
            periodSeconds: 3
          livenessProbe:
            httpGet:
              path: /health/live
              port: 8080
            initialDelaySeconds: 3
            periodSeconds: 5
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities:
              drop: ["ALL"]
---
apiVersion: v1
kind: Service
metadata:
  name: $ReleaseName
  namespace: $namespace
spec:
  selector:
    app.kubernetes.io/instance: $ReleaseName
  ports:
    - port: 80
      targetPort: 8080
"@

$releaseJson = [ordered]@{
  origin = 'REAL_LOCAL'
  environment = $TargetEnv
  namespace = $namespace
  name = $ReleaseName
  sha = $Sha
  digest = $Digest
  configDigest = $ConfigDigest
  image = $verifiedTag
  promotedAt = [DateTimeOffset]::UtcNow.ToString('o')
} | ConvertTo-Json -Depth 4

Set-Content -LiteralPath (Join-Path $envDir 'workload.yaml') -Value $manifestYaml -Encoding utf8NoBOM
Set-Content -LiteralPath (Join-Path $envDir 'release.json') -Value $releaseJson -Encoding utf8NoBOM

Push-Location $work
try {
  git config user.name 'Chaski Promoter'
  git config user.email 'chaski@local'
  git add "$TargetEnv/workload.yaml" "$TargetEnv/release.json"
  $status = git status --porcelain
  if ($status) {
    git commit -m "promote($TargetEnv): $Sha ($shortDigest)" | Out-Null
    git push origin HEAD:refs/heads/main | Out-Null
  }
  $observedCommit = (git rev-parse HEAD).Trim()
} finally {
  Pop-Location
  Remove-Item -Recurse -Force $work
}

# Aplicar manifiesto y esperar rollout monitorizado en kind
$manifestYaml | kubectl @cluster apply -f - | Out-Null
kubectl @cluster -n $namespace rollout status "deployment/$ReleaseName" --timeout=90s | Out-Null

# Comprobar pod listo y respuesta HTTP /health/ready vía API server proxy
$pod = (kubectl @cluster -n $namespace get pods -l "app.kubernetes.io/instance=$ReleaseName" -o json | ConvertFrom-Json).items |
  Where-Object { -not $_.metadata.deletionTimestamp -and $_.status.containerStatuses.ready -eq $true } |
  Select-Object -First 1
if (-not $pod) { throw "No hay pod listo en $namespace tras el rollout." }

$healthBody = kubectl @cluster get --raw "/api/v1/namespaces/$namespace/services/${ReleaseName}:80/proxy/health/ready"
$healthJson = $healthBody | ConvertFrom-Json
if ($healthJson.status -cne 'ready') {
  throw "Respuesta /health/ready inesperada en ${namespace}: $healthBody"
}

[ordered]@{
  origin = 'REAL_LOCAL'
  targetEnv = $TargetEnv
  namespace = $namespace
  releaseName = $ReleaseName
  sha = $Sha
  digest = $Digest
  image = $verifiedTag
  observedCommit = $observedCommit
  podName = $pod.metadata.name
  health = $healthJson.status
  state = 'HEALTHY'
} | ConvertTo-Json -Depth 4 -Compress
