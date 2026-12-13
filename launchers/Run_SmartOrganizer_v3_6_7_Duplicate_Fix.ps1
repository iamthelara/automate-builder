# SmartOrganizer v3.6.7 dictionary-key lookup repair.
# Run from the extracted ZIP folder using PowerShell 7.
[CmdletBinding()]
param(
    [string] $InputFlow = '',
    [string] $Builder = ''
)
$ErrorActionPreference = 'Stop'
$desktop = Join-Path $env:USERPROFILE 'Desktop'
if ([string]::IsNullOrWhiteSpace($Builder)) {
    $Builder = Join-Path $desktop 'AutomateWebBuilder'
}
if (!(Test-Path -LiteralPath $Builder -PathType Container)) {
    throw "AutomateWebBuilder directory not found: $Builder"
}
$builder = (Resolve-Path -LiteralPath $Builder).Path

if ([string]::IsNullOrWhiteSpace($InputFlow)) {
    $names = @(
        'SmartOrganizer-v3_6_6-HISTORY-MODE-FOLDERS-TEST.flo',
        'SmartOrganizer-v3_6_5-DIRECT-PRESETS-TEST.flo',
        'SmartOrganizer-v3_6_4-MODE-PRESETS-TEST.flo'
    )
    foreach ($name in $names) {
        foreach ($folder in @($desktop, $PSScriptRoot)) {
            $candidate = Join-Path $folder $name
            if (Test-Path -LiteralPath $candidate -PathType Leaf) {
                $InputFlow = $candidate
                break
            }
        }
        if (-not [string]::IsNullOrWhiteSpace($InputFlow)) { break }
    }
}
if ([string]::IsNullOrWhiteSpace($InputFlow) -or
    !(Test-Path -LiteralPath $InputFlow -PathType Leaf)) {
    throw "No supported input .flo found on Desktop or beside launcher. Provide -InputFlow 'C:\path\your.flo'."
}
$inputPath = (Resolve-Path -LiteralPath $InputFlow).Path
$target = Join-Path (Split-Path -Parent $inputPath) 'SmartOrganizer-v3_6_7-DUPLICATE-KEY-FIX-TEST.flo'
if (Test-Path -LiteralPath $target) { throw "Output already exists. Refusing to overwrite: $target" }

$tsSource = Join-Path $PSScriptRoot 'SmartOrganizer_v3_6_7_Fix_Duplicate_Key_Lookups.ts'
if (!(Test-Path -LiteralPath $tsSource -PathType Leaf)) { throw "Missing TypeScript in extracted package: $tsSource" }
$tsDest = Join-Path $builder 'SmartOrganizer_v3_6_7_Fix_Duplicate_Key_Lookups.ts'
$tsxCmd = Join-Path $builder 'node_modules\.bin\tsx.cmd'
if (!(Test-Path -LiteralPath $tsxCmd -PathType Leaf)) {
    throw "Cannot locate tsx.cmd: $tsxCmd. Your AutomateWebBuilder dependencies must be installed first."
}
$log = Join-Path (Split-Path -Parent $inputPath) 'SmartOrganizer-v3_6_7-build-log.txt'
Copy-Item -LiteralPath $tsSource -Destination $tsDest -Force
Write-Host "SOURCE: $inputPath" -ForegroundColor Cyan
Write-Host "OUTPUT: $target" -ForegroundColor Cyan
Write-Host "LOG:    $log" -ForegroundColor Cyan
Push-Location -LiteralPath $builder
try {
    & $tsxCmd $tsDest $inputPath 2>&1 | Tee-Object -FilePath $log
    if ($LASTEXITCODE -ne 0) { throw "Build failed (exit $LASTEXITCODE). See $log" }
    if (!(Test-Path -LiteralPath $target -PathType Leaf)) {
        throw "Build exited without creating expected output: $target"
    }
    Write-Host "\nSUCCESS: $target" -ForegroundColor Green
    Write-Host 'Android: test with disposable files from two folders under ONE selected parent. Cancel before any move.' -ForegroundColor Yellow
}
finally { Pop-Location }
