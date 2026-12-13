# v3.6.3 preset-prompt upgrade.
# Extract ZIP anywhere, then run this file in PowerShell 7.
# Requires Desktop\AutomateWebBuilder and Desktop\v3.6.2 native .flo.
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
        (Join-Path $PSScriptRoot 'SmartOrganizer-v3_6_2-IMMEDIATE-CHECKS-TEST.flo'),
        (Join-Path $env:USERPROFILE 'Desktop\SmartOrganizer-v3_6_2-IMMEDIATE-CHECKS-TEST.flo')
    )
    $InputFlow = $candidates | Where-Object {
        Test-Path -LiteralPath $_ -PathType Leaf
    } | Select-Object -First 1
}
if ([string]::IsNullOrWhiteSpace($InputFlow) -or
    !(Test-Path -LiteralPath $InputFlow -PathType Leaf)) {
    throw "Cannot locate v3.6.2 .flo. Put it on Desktop or beside this launcher, or use -InputFlow 'C:\full\path\file.flo'."
}
$InputFlow = (Resolve-Path -LiteralPath $InputFlow).Path
if (!(Test-Path -LiteralPath $Repository -PathType Container)) {
    throw "AutomateWebBuilder not found: $Repository"
}
$tsSource = Join-Path $PSScriptRoot 'SmartOrganizer_v3_6_3_Preset_Prompts.ts'
if (!(Test-Path -LiteralPath $tsSource -PathType Leaf)) {
    throw "TypeScript is missing from extracted ZIP: $tsSource"
}
$tsDestination = Join-Path $Repository 'SmartOrganizer_v3_6_3_Preset_Prompts.ts'
$tsx = Join-Path $Repository 'node_modules\.bin\tsx.cmd'
if (!(Test-Path -LiteralPath $tsx -PathType Leaf)) {
    throw "tsx executable is missing: $tsx"
}
$out = Join-Path (Split-Path $InputFlow -Parent) 'SmartOrganizer-v3_6_3-PRESET-PROMPTS-TEST.flo'
if (Test-Path -LiteralPath $out) {
    throw "Refusing to overwrite existing output: $out"
}
$log = Join-Path (Split-Path $InputFlow -Parent) 'SmartOrganizer-v3_6_3-build-log.txt'
Copy-Item -LiteralPath $tsSource -Destination $tsDestination -Force
Push-Location -LiteralPath $Repository
try {
    Write-Host "SOURCE: $InputFlow" -ForegroundColor Cyan
    Write-Host "OUTPUT: $out" -ForegroundColor Cyan
    & $tsx $tsDestination $InputFlow 2>&1 | Tee-Object -FilePath $log
    if ($LASTEXITCODE -ne 0) {
        throw "Build failed. See: $log"
    }
    if (!(Test-Path -LiteralPath $out -PathType Leaf)) {
        throw "Builder returned successfully but output is missing."
    }
    Write-Host "`nNATIVE LINT" -ForegroundColor Cyan
    & npm.cmd run lint -- $out 2>&1 | Tee-Object -FilePath $log -Append
    if ($LASTEXITCODE -ne 0) {
        throw "Native lint failed. See: $log"
    }
    Write-Host "`nSUCCESS: $out" -ForegroundColor Green
    Write-Host "Android test: disposable folders only. Cancel before moving files." -ForegroundColor Yellow
} finally {
    Pop-Location
}
