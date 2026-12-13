# SmartOrganizer v3.6.4: category-specific saved-preset folders.
# Run this script from the extracted ZIP folder with PowerShell 7.
# Requires native v3.6.2 baseline and AutomateWebBuilder on Desktop.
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
        (Join-Path $PSScriptRoot 'SmartOrganizer-v3_6_2-IMMEDIATE-CHECKS-TEST.flo'),
        (Join-Path $env:USERPROFILE 'Desktop\SmartOrganizer-v3_6_2-IMMEDIATE-CHECKS-TEST.flo')
    )
    $InputFlow = $candidates | Where-Object {
        Test-Path -LiteralPath $_ -PathType Leaf
    } | Select-Object -First 1
}
if ([string]::IsNullOrWhiteSpace($InputFlow) -or
    !(Test-Path -LiteralPath $InputFlow -PathType Leaf)) {
    throw "Missing v3.6.2 .flo. Place it on Desktop or beside the launcher, or use -InputFlow 'C:\path\flow.flo'."
}
$InputFlow = (Resolve-Path -LiteralPath $InputFlow).Path
if (!(Test-Path -LiteralPath $BuilderFolder -PathType Container)) {
    throw "Cannot locate AutomateWebBuilder: $BuilderFolder"
}
$sourceTs = Join-Path $PSScriptRoot 'SmartOrganizer_v3_6_4_Mode_Presets.ts'
if (!(Test-Path -LiteralPath $sourceTs -PathType Leaf)) {
    throw "Extracted TypeScript missing: $sourceTs"
}
$tsx = Join-Path $BuilderFolder 'node_modules\.bin\tsx.cmd'
if (!(Test-Path -LiteralPath $tsx -PathType Leaf)) {
    throw "Missing tsx dependency: $tsx"
}
$out = Join-Path (Split-Path $InputFlow -Parent) 'SmartOrganizer-v3_6_4-MODE-PRESETS-TEST.flo'
$log = Join-Path (Split-Path $InputFlow -Parent) 'SmartOrganizer-v3_6_4-build-log.txt'
if (Test-Path -LiteralPath $out -PathType Leaf) {
    throw "Output already exists; refusing to overwrite it: $out"
}
$targetTs = Join-Path $BuilderFolder 'SmartOrganizer_v3_6_4_Mode_Presets.ts'
Copy-Item -LiteralPath $sourceTs -Destination $targetTs -Force
Write-Host "SOURCE: $InputFlow" -ForegroundColor Cyan
Write-Host "OUTPUT: $out" -ForegroundColor Cyan
Write-Host "LOG:    $log" -ForegroundColor Cyan
Push-Location -LiteralPath $BuilderFolder
try {
    & $tsx $targetTs $InputFlow 2>&1 | Tee-Object -FilePath $log
    $code = $LASTEXITCODE
    if ($code -ne 0) {
        throw "Native build failed with exit code $code. See $log"
    }
    if (!(Test-Path -LiteralPath $out -PathType Leaf)) {
        throw "Builder finished but the output .flo file was not created. See $log"
    }
    Write-Host "SUCCESS: $out" -ForegroundColor Green
    Write-Host 'Only test on disposable Android folders. Do not overwrite or delete previous flows.' -ForegroundColor Yellow
} finally {
    Pop-Location
}
