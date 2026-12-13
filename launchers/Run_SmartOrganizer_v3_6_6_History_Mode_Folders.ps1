# SmartOrganizer v3.6.6 — new history folders by 01 / 02 / 06.
# Open PowerShell in extracted ZIP folder and run:
# pwsh -NoProfile -ExecutionPolicy Bypass -File ".\Run_SmartOrganizer_v3_6_6_History_Mode_Folders.ps1"
[CmdletBinding()]
param(
  [string]$InputFlow = '',
  [string]$BuilderDirectory = ''
)
$ErrorActionPreference = 'Stop'
if ([string]::IsNullOrWhiteSpace($BuilderDirectory)) {
  $BuilderDirectory = Join-Path $env:USERPROFILE 'Desktop\AutomateWebBuilder'
}
if ([string]::IsNullOrWhiteSpace($InputFlow)) {
  $desktop = Join-Path $env:USERPROFILE 'Desktop'
  $candidates = @(
    (Join-Path $PSScriptRoot 'SmartOrganizer-v3_6_5-DIRECT-PRESETS-TEST.flo'),
    (Join-Path $desktop 'SmartOrganizer-v3_6_5-DIRECT-PRESETS-TEST.flo'),
    (Join-Path $PSScriptRoot 'SmartOrganizer-v3_6_4-MODE-PRESETS-TEST.flo'),
    (Join-Path $desktop 'SmartOrganizer-v3_6_4-MODE-PRESETS-TEST.flo')
  )
  $InputFlow = $candidates | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
}
if ([string]::IsNullOrWhiteSpace($InputFlow) -or !(Test-Path -LiteralPath $InputFlow -PathType Leaf)) {
  throw 'Cannot find v3.6.5 or v3.6.4 .flo. Put it on Desktop or use -InputFlow "C:\path\file.flo".'
}
if (!(Test-Path -LiteralPath $BuilderDirectory -PathType Container)) {
  throw "AutomateWebBuilder is missing: $BuilderDirectory"
}
$InputFlow = (Resolve-Path -LiteralPath $InputFlow).Path
$sourceTS = Join-Path $PSScriptRoot 'SmartOrganizer_v3_6_6_History_Mode_Folders.ts'
$builderTS = Join-Path $BuilderDirectory 'SmartOrganizer_v3_6_6_History_Mode_Folders.ts'
$tsx = Join-Path $BuilderDirectory 'node_modules\.bin\tsx.cmd'
if (!(Test-Path -LiteralPath $sourceTS -PathType Leaf)) { throw "TypeScript not found: $sourceTS" }
if (!(Test-Path -LiteralPath $tsx -PathType Leaf)) { throw "AutomateWebBuilder tsx not found: $tsx" }
$output = Join-Path (Split-Path -Parent $InputFlow) 'SmartOrganizer-v3_6_6-HISTORY-MODE-FOLDERS-TEST.flo'
if (Test-Path -LiteralPath $output) { throw "Refusing to overwrite existing file: $output" }
$log = Join-Path (Split-Path -Parent $InputFlow) 'SmartOrganizer-v3_6_6-build-log.txt'
Copy-Item -LiteralPath $sourceTS -Destination $builderTS -Force
Write-Host "SOURCE: $InputFlow" -ForegroundColor Cyan
Write-Host "OUTPUT: $output" -ForegroundColor Cyan
Write-Host "LOG:    $log" -ForegroundColor Cyan
Push-Location $BuilderDirectory
try {
  & $tsx $builderTS $InputFlow 2>&1 | Tee-Object -FilePath $log
  if ($LASTEXITCODE -ne 0) { throw "Build failed (exit $LASTEXITCODE). See $log" }
  if (!(Test-Path -LiteralPath $output -PathType Leaf)) { throw 'No .flo file created; see build log.' }
  Write-Host "`nSUCCESS: $output" -ForegroundColor Green
  Write-Host 'New journals go under History/01, History/02, History/06. Legacy journals remain in History root.'
  Write-Host 'ANDROID: Test only in disposable folders and CANCEL before actual moves.' -ForegroundColor Yellow
}
finally { Pop-Location }
