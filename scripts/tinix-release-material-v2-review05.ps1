# [TINIX] Required preflight entry point for the Bản 05 Windows release.
[CmdletBinding(DefaultParameterSetName = 'Preflight')]
param(
  [Parameter(Mandatory)][string]$ReleaseRoot,
  [Parameter(Mandatory)][ValidatePattern('\A[0-9a-f]{64}\z')][string]$IndexSha256,
  [Parameter(ParameterSetName = 'Preflight')][int]$Port = 17207,
  [Parameter(ParameterSetName = 'Preflight')][string]$NodePath,
  [Parameter(ParameterSetName = 'Preflight')]
  [ValidateNotNullOrEmpty()][string]$MaterialV2ReviewRoot = 'D:/TinixCreativeStudio/projects/STILL-HERE-001',
  [Parameter(ParameterSetName = 'Preflight')]
  [Parameter(Mandatory, ParameterSetName = 'Switch')][ValidateNotNullOrEmpty()][string]$ReceiptPath,
  [Parameter(Mandatory, ParameterSetName = 'Switch')][ValidateNotNullOrEmpty()][string]$SwitchScript
)

$ErrorActionPreference = 'Stop'
$releaseDirectory = Get-Item -LiteralPath $ReleaseRoot
if (!$releaseDirectory.PSIsContainer -or $releaseDirectory.PSProvider.Name -ne 'FileSystem') {
  throw 'ReleaseRoot must identify a build directory.'
}
$releasePath = $releaseDirectory.FullName
$selectedSha = $IndexSha256.ToLowerInvariant()

function Confirm-Review05Receipt($Receipt) {
  $typography = $Receipt.materialV2Typography
  if ($Receipt.status -ne 'PASS' -or $typography.status -ne 'PASS' -or
      $typography.regions.D01.status -ne 'PASS' -or $typography.regions.D04.status -ne 'PASS') {
    throw 'Bản 05 release requires a passing typography report for D01 and D04.'
  }
  if ($Receipt.indexSha256 -cne $selectedSha) {
    throw "Bản 05 QA receipt SHA-256 ($($Receipt.indexSha256)) differs from the selected build SHA-256 ($selectedSha)."
  }
  $importer = $typography.importer
  if ($importer.path -cnotmatch '\A/assets/material-v2-editor-[A-Za-z0-9_-]+\.js\z' -or
      $importer.sha256 -cnotmatch '\A[0-9a-f]{64}\z' -or
      $importer.sha256 -cne $importer.servedSha256 -or $importer.sha256 -cne $importer.buildSha256) {
    throw 'Bản 05 release requires verified Chromium importer bundle evidence. Run Windows QA again.'
  }
}

if ($PSCmdlet.ParameterSetName -eq 'Switch') {
  $activation = Get-Item -LiteralPath $SwitchScript
  if ($activation.PSIsContainer -or $activation.PSProvider.Name -ne 'FileSystem' -or $activation.Extension -ne '.ps1') {
    throw 'SwitchScript must identify a PowerShell activation script.'
  }
  $receipt = Get-Content -LiteralPath $ReceiptPath -Raw | ConvertFrom-Json
  Confirm-Review05Receipt $receipt
  # Read the same index the candidate preflight served, immediately before invoking activation.
  $currentSha = (Get-FileHash -LiteralPath (Join-Path $releasePath 'dist/index.html') -Algorithm SHA256).Hash.ToLowerInvariant()
  if ($currentSha -cne $selectedSha) {
    throw "Bản 05 build on disk SHA-256 ($currentSha) differs from the verified QA receipt SHA-256 ($selectedSha)."
  }
  $importer = $receipt.materialV2Typography.importer
  $importerFile = Join-Path $releasePath ('dist' + $importer.path)
  $importerSha = (Get-FileHash -LiteralPath $importerFile -Algorithm SHA256).Hash.ToLowerInvariant()
  if ($importerSha -cne $importer.sha256) {
    throw "Bản 05 importer bundle SHA-256 ($importerSha) differs from the Chromium QA SHA-256 ($($importer.sha256)) for $($importer.path)."
  }
  $LASTEXITCODE = 0
  & $activation.FullName -ReleaseRoot $releasePath -IndexSha256 $selectedSha
  if ($LASTEXITCODE -ne 0) {
    throw "Bản 05 activation failed (exit $LASTEXITCODE)."
  }
  return
}

$preflight = @{
  ReleaseRoot = $releasePath
  IndexSha256 = $selectedSha
  Port = $Port
  MaterialV2ReviewRoot = $MaterialV2ReviewRoot
}
if ($NodePath) {
  $preflight.NodePath = $NodePath
}

$report = & (Join-Path $PSScriptRoot 'tinix-release-preflight.ps1') @preflight
Confirm-Review05Receipt $report
if ($ReceiptPath) {
  $report | ConvertTo-Json -Depth 12 | Set-Content -LiteralPath $ReceiptPath -Encoding utf8
}
$report
