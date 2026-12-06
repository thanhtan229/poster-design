# [TINIX] Required preflight entry point for the Bản 05 Windows release.
param(
  [Parameter(Mandatory)][string]$ReleaseRoot,
  [Parameter(Mandatory)][string]$IndexSha256,
  [int]$Port = 17207,
  [string]$NodePath,
  [ValidateNotNullOrEmpty()][string]$MaterialV2ReviewRoot = 'D:/TinixCreativeStudio/projects/STILL-HERE-001'
)

$ErrorActionPreference = 'Stop'
$preflight = @{
  ReleaseRoot = $ReleaseRoot
  IndexSha256 = $IndexSha256
  Port = $Port
  MaterialV2ReviewRoot = $MaterialV2ReviewRoot
}
if ($NodePath) {
  $preflight.NodePath = $NodePath
}

$report = & (Join-Path $PSScriptRoot 'tinix-release-preflight.ps1') @preflight
$typography = $report.materialV2Typography
if ($typography.status -ne 'PASS' -or
    $typography.regions.D01.status -ne 'PASS' -or
    $typography.regions.D04.status -ne 'PASS') {
  throw 'Bản 05 release requires a passing typography report for D01 and D04.'
}
$report
