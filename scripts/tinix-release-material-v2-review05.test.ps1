# [TINIX] Exercise the real Bản 05 activation guard with a synthetic build and receipt.
$ErrorActionPreference = 'Stop'
$releaseCommand = Join-Path $PSScriptRoot 'tinix-release-material-v2-review05.ps1'
$tempRoot = [IO.Path]::TrimEndingDirectorySeparator((Resolve-Path -LiteralPath ([IO.Path]::GetTempPath())).ProviderPath)
$fixtureName = 'tinix-review05-activation-' + [Guid]::NewGuid().ToString('N')
$fixture = Join-Path $tempRoot $fixtureName
$receiptPath = Join-Path $fixture 'receipt.json'
$switchScript = Join-Path $fixture 'switch-probe.ps1'
$indexPath = Join-Path $fixture 'dist/index.html'
$bundlePath = '/assets/material-v2-editor-fixture.js'
$bundleFile = Join-Path $fixture ('dist' + $bundlePath)
$switchLog = Join-Path $fixture 'switch-calls.txt'

function Get-Sha256([string]$File) {
  (Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash.ToLowerInvariant()
}

New-Item -ItemType Directory -Path $fixture | Out-Null
try {
  New-Item -ItemType Directory -Path (Join-Path $fixture 'dist/assets') | Out-Null
  Set-Content -LiteralPath $indexPath -Value '<script type="module" src="/assets/material-v2-editor-fixture.js"></script>' -Encoding utf8
  Set-Content -LiteralPath $bundleFile -Value 'export const fixture = true;' -Encoding utf8
  $indexSha = Get-Sha256 $indexPath
  $bundleSha = Get-Sha256 $bundleFile
  @{
    status = 'PASS'
    indexSha256 = $indexSha
    materialV2Typography = @{
      status = 'PASS'
      regions = @{ D01 = @{ status = 'PASS' }; D04 = @{ status = 'PASS' } }
      importer = @{ path = $bundlePath; sha256 = $bundleSha; servedSha256 = $bundleSha; buildSha256 = $bundleSha }
    }
  } | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $receiptPath -Encoding utf8
  @'
param([Parameter(Mandatory)][string]$ReleaseRoot,[Parameter(Mandatory)][string]$IndexSha256)
"$ReleaseRoot|$IndexSha256" | Add-Content -LiteralPath (Join-Path $PSScriptRoot 'switch-calls.txt')
'@ | Set-Content -LiteralPath $switchScript -Encoding utf8

  $switch = @{ ReleaseRoot = $fixture; IndexSha256 = $indexSha; ReceiptPath = $receiptPath; SwitchScript = $switchScript }
  & $releaseCommand @switch
  $callsBeforeMutation = @(Get-Content -LiteralPath $switchLog)
  if ($callsBeforeMutation.Count -ne 1 -or $callsBeforeMutation[0] -cne "$fixture|$indexSha") {
    throw 'The matching build must call the switch probe exactly once with the verified build.'
  }

  Add-Content -LiteralPath $bundleFile -Value '/* changed after QA */' -Encoding utf8
  $changedBundleSha = Get-Sha256 $bundleFile
  if ((Get-Sha256 $indexPath) -cne $indexSha -or $changedBundleSha -ceq $bundleSha) {
    throw 'The fixture must change the bundle while keeping index.html byte-identical.'
  }

  $rejection = $null
  try {
    & $releaseCommand @switch
  } catch {
    $rejection = $_.Exception.Message
  }
  $callsAfterMutation = @(Get-Content -LiteralPath $switchLog).Count - $callsBeforeMutation.Count
  if ($callsAfterMutation -ne 0) { throw "The changed bundle called the switch probe $callsAfterMutation time(s)." }
  if ($rejection -cnotlike "*importer bundle SHA-256 ($changedBundleSha)*Chromium QA SHA-256 ($bundleSha)*") {
    throw "The release command must reject the changed importer SHA-256. Actual result: $rejection"
  }

  $result = [pscustomobject]@{
    status = 'PASS'
    indexSha256 = $indexSha
    originalBundleSha256 = $bundleSha
    mutatedBundleSha256 = $changedBundleSha
    matchingSwitchCalls = $callsBeforeMutation.Count
    mismatchedSwitchCalls = $callsAfterMutation
    rejection = $rejection
  }
} finally {
  $resolvedFixture = (Resolve-Path -LiteralPath $fixture).ProviderPath
  if ((Split-Path -Path $resolvedFixture -Parent) -ne $tempRoot -or
      (Split-Path -Path $resolvedFixture -Leaf) -ne $fixtureName) {
    throw 'Unexpected test cleanup path.'
  }
  Remove-Item -LiteralPath $resolvedFixture -Recurse -Force
}
$result | ConvertTo-Json
