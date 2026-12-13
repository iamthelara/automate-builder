# SmartOrganizer v3.6.2 - set duplicate-scanner File exists blocks to Immediately.
[CmdletBinding()]
param(
  [string]$InputFlow = (Join-Path -Path $env:USERPROFILE -ChildPath 'Desktop\SmartOrganizer-v3_6_1-NONBLOCKING-TEST.flo'),
  [string]$Repository = (Join-Path -Path $env:USERPROFILE -ChildPath 'Desktop\AutomateWebBuilder')
)
$ErrorActionPreference = 'Stop'
$source = Join-Path -Path $PSScriptRoot -ChildPath 'SmartOrganizer_v3_6_2_ImmediateFileChecks.ts'
$target = Join-Path -Path $Repository -ChildPath 'SmartOrganizer_v3_6_2_ImmediateFileChecks.ts'
$tsx = Join-Path -Path $Repository -ChildPath 'node_modules\.bin\tsx.cmd'
$outputParent = Split-Path -Path $InputFlow -Parent
$output = Join-Path -Path $outputParent -ChildPath 'SmartOrganizer-v3_6_2-IMMEDIATE-CHECKS-TEST.flo'
$log = Join-Path -Path $outputParent -ChildPath 'SmartOrganizer-v3_6_2-build-log.txt'
if (-not (Test-Path -LiteralPath $source -PathType Leaf)) { throw "Patch missing: $source" }
if ((Get-Item -LiteralPath $source).Length -lt 4000) { throw 'Patch unexpectedly small or incomplete.' }
if (-not (Test-Path -LiteralPath $InputFlow -PathType Leaf)) { throw "Input v3.6.1 FLO missing: $InputFlow" }
if (-not (Test-Path -LiteralPath $Repository -PathType Container)) { throw "AutomateWebBuilder missing: $Repository" }
if (-not (Test-Path -LiteralPath $tsx -PathType Leaf)) { throw "tsx missing: $tsx" }
if (Test-Path -LiteralPath $output) { throw "Refusing to overwrite existing output: $output" }
Copy-Item -LiteralPath $source -Destination $target -Force
Push-Location -LiteralPath $Repository
try {
  Write-Host "SOURCE: $InputFlow" -ForegroundColor Cyan
  Write-Host "OUTPUT: $output" -ForegroundColor Cyan
  & $tsx $target $InputFlow 2>&1 | Tee-Object -FilePath $log
  $code = $LASTEXITCODE
  if ($code -ne 0) { throw "Native patch failed (exit $code). See $log" }
  if (-not (Test-Path -LiteralPath $output -PathType Leaf)) { throw 'Output FLO not created.' }
  Write-Host "`n=== NATIVE LINT ===" -ForegroundColor Cyan
  & npm.cmd run lint -- $output 2>&1 | Tee-Object -FilePath $log -Append
  $code = $LASTEXITCODE
  if ($code -ne 0) { throw "Lint failed (exit $code). See $log" }
  Write-Host "`nSUCCESS: $output" -ForegroundColor Green
  Write-Host 'TEST ONLY: cancel at final preview; never run against your full storage root yet.' -ForegroundColor Yellow
} finally { Pop-Location }
