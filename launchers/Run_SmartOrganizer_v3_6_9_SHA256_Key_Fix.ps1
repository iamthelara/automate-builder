# SmartOrganizer v3.6.9 -- SHA-256 regex and six dictionary key fixes.
# Extract the ZIP; open PowerShell in its folder; run this script.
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
    throw "AutomateWebBuilder not found: $Builder"
}
if ([string]::IsNullOrWhiteSpace($InputFlow)) {
    foreach ($folder in @($desktop, $PSScriptRoot)) {
        $candidate = Join-Path $folder 'SmartOrganizer-v3_6_8-SHA256-DIAGNOSTICS-TEST.flo'
        if (Test-Path -LiteralPath $candidate -PathType Leaf) {
            $InputFlow = $candidate
            break
        }
    }
}
if ([string]::IsNullOrWhiteSpace($InputFlow) -or
    !(Test-Path -LiteralPath $InputFlow -PathType Leaf)) {
    throw "Cannot locate v3.6.8 native .flo on Desktop or in this folder. Supply -InputFlow with its full path."
}
$InputFlow = (Resolve-Path -LiteralPath $InputFlow).Path
$output = Join-Path (Split-Path -Parent $InputFlow) 'SmartOrganizer-v3_6_9-SHA256-KEY-FIX-TEST.flo'
if (Test-Path -LiteralPath $output) {
    throw "Refusing to overwrite an existing output: $output"
}
$tsSource = Join-Path $PSScriptRoot 'SmartOrganizer_v3_6_9_SHA256_REGEX_AND_KEY_FIX.ts'
if (!(Test-Path -LiteralPath $tsSource -PathType Leaf)) {
    throw "TypeScript missing from extracted package: $tsSource"
}
$tsDest = Join-Path $Builder 'SmartOrganizer_v3_6_9_SHA256_REGEX_AND_KEY_FIX.ts'
$tsx = Join-Path $Builder 'node_modules\.bin\tsx.cmd'
if (!(Test-Path -LiteralPath $tsx -PathType Leaf)) {
    throw "Cannot find tsx.cmd: $tsx"
}
$log = Join-Path $desktop 'SmartOrganizer-v3_6_9-build-log.txt'
Copy-Item -LiteralPath $tsSource -Destination $tsDest -Force
Write-Host "SOURCE: $InputFlow" -ForegroundColor Cyan
Write-Host "OUTPUT: $output" -ForegroundColor Cyan
Write-Host "LOG:    $log" -ForegroundColor Cyan
Push-Location -LiteralPath $Builder
try {
    & $tsx $tsDest $InputFlow 2>&1 | Tee-Object -FilePath $log
    if ($LASTEXITCODE -ne 0) {
        throw "Native patch failed (exit $LASTEXITCODE). See $log"
    }
    if (!(Test-Path -LiteralPath $output -PathType Leaf)) {
        throw "The builder did not generate $output"
    }
    Write-Host "`nSUCCESS: $output" -ForegroundColor Green
    Write-Host "Test on disposable copies; cancel at MOVE DUPLICATES confirmation." -ForegroundColor Yellow
}
finally {
    Pop-Location
}
