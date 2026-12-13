# SmartOrganizer v3.6.10 — SHA-256 validation test fix
# Open PowerShell in the extracted ZIP folder, then run this script.
[CmdletBinding()]
param(
    [string]$InputFlow = '',
    [string]$Builder = ''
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
    foreach ($dir in @($desktop,$PSScriptRoot)) {
        $p = Join-Path $dir 'SmartOrganizer-v3_6_9-SHA256-KEY-FIX-TEST.flo'
        if (Test-Path -LiteralPath $p -PathType Leaf) {
            $InputFlow = $p
            break
        }
    }
}
if ([string]::IsNullOrWhiteSpace($InputFlow) -or
    !(Test-Path -LiteralPath $InputFlow -PathType Leaf)) {
    throw "Cannot find v3.6.9 .flo on Desktop or beside this launcher. Use -InputFlow to supply the full path."
}
$InputFlow = (Resolve-Path -LiteralPath $InputFlow).Path
$target = Join-Path (Split-Path -Parent $InputFlow) 'SmartOrganizer-v3_6_10-SHA256-OUTPUT-FIX-TEST.flo'
if (Test-Path -LiteralPath $target) {
    throw "Output already exists; refusing to overwrite: $target"
}
$script = Join-Path $PSScriptRoot 'SmartOrganizer_v3_6_10_SHA256_OUTPUT_VALIDATION_FIX.ts'
if (!(Test-Path -LiteralPath $script -PathType Leaf)) {
    throw "TypeScript missing from extracted ZIP: $script"
}
$runner = Join-Path $Builder 'node_modules\.bin\tsx.cmd'
if (!(Test-Path -LiteralPath $runner -PathType Leaf)) {
    throw "tsx.cmd missing: $runner"
}
$dest = Join-Path $Builder 'SmartOrganizer_v3_6_10_SHA256_OUTPUT_VALIDATION_FIX.ts'
$log = Join-Path $desktop 'SmartOrganizer-v3_6_10-build-log.txt'
Copy-Item -LiteralPath $script -Destination $dest -Force
Write-Host "SOURCE: $InputFlow" -ForegroundColor Cyan
Write-Host "OUTPUT: $target" -ForegroundColor Cyan
Write-Host "LOG:    $log" -ForegroundColor Cyan
Push-Location -LiteralPath $Builder
try {
    & $runner $dest $InputFlow 2>&1 | Tee-Object -FilePath $log
    if ($LASTEXITCODE -ne 0) {
        throw "Native patch failed (exit $LASTEXITCODE); see $log"
    }
    if (!(Test-Path -LiteralPath $target -PathType Leaf)) {
        throw "Native patch command completed without creating the output."
    }
    Write-Host "`nSUCCESS: $target" -ForegroundColor Green
    Write-Host "Import and scan TEST files only; CANCEL any move confirmation." -ForegroundColor Yellow
} finally {
    Pop-Location
}
