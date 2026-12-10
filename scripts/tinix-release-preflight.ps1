param(
  [Parameter(Mandatory)][string]$ReleaseRoot,
  [Parameter(Mandatory)][string]$IndexSha256,
  [int]$Port = 17207,
  [string]$NodePath,
  [string]$MaterialV2ReviewRoot,
  [string]$CatalogDbPath
)

$ErrorActionPreference = 'Stop'
if (!$NodePath) {
  $NodePath = (Get-Command node -CommandType Application | Select-Object -First 1).Source
}
if (![IO.Path]::IsPathFullyQualified($NodePath) -or !(Test-Path -LiteralPath $NodePath -PathType Leaf)) {
  throw 'Provide one absolute executable path for Node.'
}
$runner = Join-Path $PSScriptRoot 'tinix-release-preflight.mjs'
$argsForPreflight = @('--node', $NodePath, '--release', $ReleaseRoot, '--port', $Port, '--index-sha256', $IndexSha256)
if ($MaterialV2ReviewRoot) {
  $argsForPreflight += @('--material-v2-review-root', $MaterialV2ReviewRoot)
}
# [TINIX] Optional real catalog snapshot for the isolated browser lifecycle check.
if ($CatalogDbPath) {
  $argsForPreflight += @('--catalog-db-path', $CatalogDbPath)
}
$report = & $NodePath $runner @argsForPreflight
if ($LASTEXITCODE -ne 0) {
  throw "Release preflight failed (exit $LASTEXITCODE). $report"
}
$result = $report | ConvertFrom-Json
if ($result.status -ne 'PASS') { throw 'Release preflight did not return a passing report.' }
$result
