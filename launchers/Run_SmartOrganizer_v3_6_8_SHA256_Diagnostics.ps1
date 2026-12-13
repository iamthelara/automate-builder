# SmartOrganizer v3.6.8 SHA-256 diagnostic patch.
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
        $candidate = Join-Path $folder 'SmartOrganizer-v3_6_7-DUPLICATE-KEY-FIX-TEST.flo'
        if (Test-Path -LiteralPath $candidate -PathType Leaf) {
            $InputFlow = $candidate
            break
        }
    }
}
if ([string]::IsNullOrWhiteSpace($InputFlow) -or !(Test-Path -LiteralPath $InputFlow -PathType Leaf)) {
    throw "Cannot locate v3.6.7 .flo; put it on Desktop or beside this script, or pass -InputFlow with its path."
}
$InputFlow = (Resolve-Path -LiteralPath $InputFlow).Path
$target = Join-Path (Split-Path -Parent $InputFlow) 'SmartOrganizer-v3_6_8-SHA256-DIAGNOSTICS-TEST.flo'
if (Test-Path -LiteralPath $target) { throw "Output exists, refusing to overwrite: $target" }
$tsFile = Join-Path $PSScriptRoot 'SmartOrganizer_v3_6_8_SHA256_DIAGNOSTICS.ts'
if (!(Test-Path -LiteralPath $tsFile -PathType Leaf)) { throw "Missing TypeScript in extracted ZIP: $tsFile" }
$tsDest = Join-Path $Builder 'SmartOrganizer_v3_6_8_SHA256_DIAGNOSTICS.ts'
$tsx = Join-Path $Builder 'node_modules\.bin\tsx.cmd'
if (!(Test-Path -LiteralPath $tsx -PathType Leaf)) { throw "Missing tsx.cmd: $tsx" }
$log = Join-Path $desktop 'SmartOrganizer-v3_6_8-build-log.txt'
Copy-Item -LiteralPath $tsFile -Destination $tsDest -Force
Write-Host "SOURCE: $InputFlow" -ForegroundColor Cyan
Write-Host "OUTPUT: $target" -ForegroundColor Cyan
Push-Location -LiteralPath $Builder
try {
    & $tsx $tsDest $InputFlow 2>&1 | Tee-Object -FilePath $log
    if ($LASTEXITCODE -ne 0) { throw "Build failed (exit $LASTEXITCODE). Log: $log" }
    if (!(Test-Path -LiteralPath $target)) { throw "Build did not create $target" }
    Write-Host "SUCCESS: $target" -ForegroundColor Green
    Write-Host 'Android: scan disposable files only, screenshot hash diagnostics. Do not move any files.' -ForegroundColor Yellow
}
finally { Pop-Location }
