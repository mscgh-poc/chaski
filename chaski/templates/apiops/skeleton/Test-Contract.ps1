param(
  [ValidatePattern('^[a-zA-Z0-9_/-]+\.json$')][string]$Base = 'baseline/openapi.json',
  [ValidatePattern('^[a-zA-Z0-9_/-]+\.json$')][string]$Revision = 'openapi.json',
  [switch]$NewMajor
)
$ErrorActionPreference = 'Stop'
$compose = Join-Path $PSScriptRoot 'compose.yaml'
# Se usan argumentos separados, nunca comandos construidos desde el contrato.
foreach ($file in @($Base, $Revision)) {
  if ($file.StartsWith('/') -or -not (Test-Path -LiteralPath (Join-Path $PSScriptRoot $file) -PathType Leaf)) {
    throw 'Contrato relativo inexistente o no permitido.'
  }
  docker compose -f $compose run --rm --no-deps spectral lint $file --ruleset .spectral.yaml --fail-severity warn
  if ($LASTEXITCODE -ne 0) { throw "Spectral rechazó $file (o la herramienta falló)." }
}
$versionArgs = @('node', 'scripts/version-policy.mjs', $Base, $Revision)
if ($NewMajor) { $versionArgs += '--new-major' }
docker compose -f $compose run --rm --no-deps node @versionArgs
if ($LASTEXITCODE -eq 2) { throw 'NEW_MAJOR_REQUIRES_REVIEW: nueva ruta/version explícita; no se publica automáticamente.' }
if ($LASTEXITCODE -ne 0) { throw 'Política de versión rechazada o herramienta indisponible.' }
docker compose -f $compose run --rm --no-deps diff breaking $Base $Revision --fail-on WARN
if ($LASTEXITCODE -ne 0) { throw 'Cambio incompatible o comparación fallida. Publicación bloqueada.' }
Write-Output 'CONTRACT_COMPATIBLE: validación local; no publica status GitHub ni despliega.'
