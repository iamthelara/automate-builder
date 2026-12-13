# v3.6.5 direct preset lists, built from user-validated v3.6.4 FLO.
# Extract ZIP and run this launcher from within its folder (PowerShell 7).
[CmdletBinding()]
param(
  [string]$InputFlow = '',
  [string]$BuilderFolder = ''
)
$ErrorActionPreference = 'Stop'
if ([string]::IsNullOrWhiteSpace($BuilderFolder)) {
  $BuilderFolder = Join-Path $env:USERPROFILE 'Desktop\AutomateWebBuilder'
}
if ([string]::IsNullOrWhiteSpace($InputFlow)) {
  $candidates = @(
    (Join-Path $PSScriptRoot 'SmartOrganizer-v3_6_4-MODE-PRESETS-TEST.flo'),
    (Join-Path $env:USERPROFILE 'Desktop\SmartOrganizer-v3_6_4-MODE-PRESETS-TEST.flo')
  )
  $InputFlow = $candidates | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
}
if ([string]::IsNullOrWhiteSpace($InputFlow) -or !(Test-Path -LiteralPath $InputFlow -PathType Leaf)) {
  throw 'Could not find SmartOrganizer-v3_6_4-MODE-PRESETS-TEST.flo. Leave it on the Desktop or pass -InputFlow "C:\full\path\file.flo".'
}
$InputFlow = (Resolve-Path -LiteralPath $InputFlow).Path
if (!(Test-Path -LiteralPath $BuilderFolder -PathType Container)) {
  throw "Missing AutomateWebBuilder folder: $BuilderFolder"
}
$sourceTs = Join-Path $PSScriptRoot 'SmartOrganizer_v3_6_5_Direct_Presets.ts'
if (!(Test-Path -LiteralPath $sourceTs -PathType Leaf)) {
  throw "Missing extracted TypeScript: $sourceTs"
}
$tsx = Join-Path $BuilderFolder 'node_modules\.bin\tsx.cmd'
if (!(Test-Path -LiteralPath $tsx -PathType Leaf)) {
  throw "Missing tsx executable: $tsx"
}
$out = Join-Path (Split-Path $InputFlow -Parent) 'SmartOrganizer-v3_6_5-DIRECT-PRESETS-TEST.flo'
$log = Join-Path (Split-Path $InputFlow -Parent) 'SmartOrganizer-v3_6_5-build-log.txt'
if (Test-Path -LiteralPath $out -PathType Leaf) {
  throw "Refusing to overwrite an existing output: $out"
}
$targetTs = Join-Path $BuilderFolder 'SmartOrganizer_v3_6_5_Direct_Presets.ts'
Copy-Item -LiteralPath $sourceTs -Destination $targetTs -Force
Write-Host "SOURCE: $InputFlow" -ForegroundColor Cyan
Write-Host "OUTPUT: $out" -ForegroundColor Cyan
Write-Host "LOG:    $log" -ForegroundColor Cyan
Push-Location -LiteralPath $BuilderFolder
try {
  & $tsx $targetTs $InputFlow 2>&1 | Tee-Object -FilePath $log
  if ($LASTEXITCODE -ne 0) { throw "Build failed (exit $LASTEXITCODE). See $log" }
  if (!(Test-Path -LiteralPath $out -PathType Leaf)) { throw "Output missing. See $log" }
  Write-Host "`nSUCCESS: $out" -ForegroundColor Green
  Write-Host 'Import into Automate and test only with disposable files. Cancel final move preview.' -ForegroundColor Yellow
} finally {
  Pop-Location
}
