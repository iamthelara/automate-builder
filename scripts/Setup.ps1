#Requires -Version 7.0
[CmdletBinding()]
param([switch]$SkipTests,[switch]$OpenViewer)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
Push-Location -LiteralPath $root
try {
    & npm.cmd ci --no-audit --no-fund
    if($LASTEXITCODE){throw 'npm ci failed'}
    & npm.cmd run build
    if($LASTEXITCODE){throw 'TypeScript check failed'}
    if(!$SkipTests){ & npm.cmd test; if($LASTEXITCODE){throw 'Tests failed'} }
    if($OpenViewer){ & pwsh -NoProfile -STA -File (Join-Path $PSScriptRoot 'Open-FloViewer.ps1') }
} finally {Pop-Location}
