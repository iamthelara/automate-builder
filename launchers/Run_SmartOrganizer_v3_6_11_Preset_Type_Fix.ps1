# SmartOrganizer v3.6.11 - fixes JSON preset validation and exclusion checks.
# Extract package to a folder and run from PowerShell 7.
[CmdletBinding()]
param(
  [string]$InputFlow = '',
  [string]$Repository = ''
)
$ErrorActionPreference = 'Stop'
$desktop = Join-Path $env:USERPROFILE 'Desktop'
if ([string]::IsNullOrWhiteSpace($Repository)) {
  $Repository = Join-Path $desktop 'AutomateWebBuilder'
}
if ([string]::IsNullOrWhiteSpace($InputFlow)) {
  foreach ($folder in @($desktop, $PSScriptRoot)) {
    $candidate = Join-Path $folder 'SmartOrganizer-v3_6_10-SHA256-OUTPUT-FIX-TEST.flo'
    if (Test-Path -LiteralPath $candidate -PathType Leaf) {
      $InputFlow = $candidate
      break
    }
  }
}
if ([string]::IsNullOrWhiteSpace($InputFlow) -or
    !(Test-Path -LiteralPath $InputFlow -PathType Leaf)) {
  throw 'Cannot find native v3.6.10 .flo. Put it on Desktop or supply -InputFlow.'
}
$InputFlow = (Resolve-Path -LiteralPath $InputFlow).Path
if (!(Test-Path -LiteralPath $Repository -PathType Container)) {
  throw "AutomateWebBuilder is missing: $Repository"
}
$originalTS = Join-Path $PSScriptRoot 'SmartOrganizer_v3_6_11_Preset_Text_Type_Fix.ts'
if (!(Test-Path -LiteralPath $originalTS -PathType Leaf)) {
  throw "Extract ZIP completely; TypeScript missing: $originalTS"
}
$tsx = Join-Path $Repository 'node_modules\.bin\tsx.cmd'
if (!(Test-Path -LiteralPath $tsx -PathType Leaf)) {
  throw "Cannot find installed tsx.cmd: $tsx"
}
$output = Join-Path (Split-Path -Parent $InputFlow) 'SmartOrganizer-v3_6_11-PRESET-TYPE-FIX-TEST.flo'
if (Test-Path -LiteralPath $output) {
  throw "Refusing to overwrite output: $output"
}
$targetTS = Join-Path $Repository 'SmartOrganizer_v3_6_11_Preset_Text_Type_Fix.ts'
Copy-Item -LiteralPath $originalTS -Destination $targetTS -Force
$log = Join-Path $desktop 'SmartOrganizer-v3_6_11-build-log.txt'
Write-Host "SOURCE: $InputFlow" -ForegroundColor Cyan
Write-Host "OUTPUT: $output" -ForegroundColor Cyan
Write-Host "LOG: $log" -ForegroundColor Cyan
Push-Location -LiteralPath $Repository
try {
  & $tsx $targetTS $InputFlow 2>&1 | Tee-Object -FilePath $log
  if ($LASTEXITCODE -ne 0) {
    throw "Build failed (exit $LASTEXITCODE). See $log"
  }
  if (!(Test-Path -LiteralPath $output -PathType Leaf)) {
    throw 'Build reported success but output was not created.'
  }
  Write-Host "SUCCESS: $output" -ForegroundColor Green
  Write-Host 'Keep v3.6.10 and all Undo journals; only use disposable files during testing.' -ForegroundColor Yellow
} finally {
  Pop-Location
}
