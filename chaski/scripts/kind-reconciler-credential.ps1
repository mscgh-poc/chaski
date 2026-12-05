#Requires -Version 7.3
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
. "$PSScriptRoot/kind-context.ps1"

$admin = Get-ChaskiKindArguments -Config admin.yaml
kubectl @admin apply -f chaski/infra/kind/reconciler.yaml
$config = kubectl @admin config view --minify --raw --flatten -o json | ConvertFrom-Json
$token = kubectl @admin -n chaski-dev create token chaski-reconciler --duration=1h
$config.users = @(@{ name = 'chaski-reconciler'; user = @{ token = $token } })
$config.contexts[0].context.user = 'chaski-reconciler'
$config | ConvertTo-Json -Depth 10 | Set-Content -LiteralPath chaski/runtime/kind/reconciler.json -Encoding utf8
'Credencial del reconciliador actualizada.'
