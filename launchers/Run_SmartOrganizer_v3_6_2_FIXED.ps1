# SmartOrganizer v3.6.2 - build immediate file-checks from native v3.6.1.
# Place this .ps1 and SmartOrganizer_v3_6_2_ImmediateFileChecks_FIXED.ts
# together in any Desktop folder, then run this script from PowerShell 7.
[CmdletBinding()]
param(
    [string]$InputFlow = '',
    [string]$Repository = ''
)
$ErrorActionPreference = 'Stop'

if ([string]::IsNullOrWhiteSpace($Repository)) {
    $Repository = Join-Path $env:USERPROFILE 'Desktop\AutomateWebBuilder'
}
if ([string]::IsNullOrWhiteSpace($InputFlow)) {
    $candidates = @(
        (Join-Path $PSScriptRoot 'SmartOrganizer-v3_6_1-NONBLOCKING-TEST.flo'),
        (Join-Path $env:USERPROFILE 'Desktop\SmartOrganizer-v3_6_1-NONBLOCKING-TEST.flo')
    )
    $InputFlow = $candidates | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
}
if ([string]::IsNullOrWhiteSpace($InputFlow) -or !(Test-Path -LiteralPath $InputFlow -PathType Leaf)) {
    throw 'Original SmartOrganizer-v3_6_1-NONBLOCKING-TEST.flo not found. Put it in THIS folder or on Desktop, or pass -InputFlow "C:\full\path\file.flo".'
}
if (!(Test-Path -LiteralPath $Repository -PathType Container)) {
    throw "AutomateWebBuilder repository missing: $Repository"
}
$source = Join-Path $PSScriptRoot 'SmartOrganizer_v3_6_2_ImmediateFileChecks_FIXED.ts'
$target = Join-Path $Repository 'SmartOrganizer_v3_6_2_ImmediateFileChecks_FIXED.ts'
$tsx = Join-Path $Repository 'node_modules\.bin\tsx.cmd'
if (!(Test-Path -LiteralPath $source -PathType Leaf)) {
    throw "Corrected TypeScript missing next to this launcher: $source"
}
if (!(Test-Path -LiteralPath $tsx -PathType Leaf)) {
    throw "tsx missing: $tsx (install project dependencies first)"
}
$outputParent = Split-Path -Path $InputFlow -Parent
$output = Join-Path $outputParent 'SmartOrganizer-v3_6_2-IMMEDIATE-CHECKS-TEST.flo'
$log = Join-Path $outputParent 'SmartOrganizer-v3_6_2-build-log.txt'
if (Test-Path -LiteralPath $output) {
    throw "Output already exists, refusing to overwrite: $output"
}

Copy-Item -LiteralPath $source -Destination $target -Force
Push-Location -LiteralPath $Repository
try {
    Write-Host "SOURCE: $InputFlow" -ForegroundColor Cyan
    Write-Host "OUTPUT: $output" -ForegroundColor Cyan
    & $tsx $target $InputFlow 2>&1 | Tee-Object -FilePath $log
    $code = $LASTEXITCODE
    if ($code -ne 0) { throw "Build failed (exit $code); read $log" }
    if (!(Test-Path -LiteralPath $output -PathType Leaf)) {
        throw "The builder exited successfully but did not create $output"
    }
    Write-Host "`n=== NATIVE LINT ===" -ForegroundColor Cyan
    & npm.cmd run lint -- $output 2>&1 | Tee-Object -FilePath $log -Append
    $code = $LASTEXITCODE
    if ($code -ne 0) { throw "Final lint failed (exit $code); read $log" }
    Write-Host "`nSUCCESS: $output" -ForegroundColor Green
    Write-Host 'TEST ONLY: Use disposable files; cancel at final move preview.' -ForegroundColor Yellow
}
finally {
    Pop-Location
}
