#Requires -Version 7.0
[CmdletBinding()]
param([switch]$SkipTests,[switch]$OpenViewer,[switch]$Developer)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
Push-Location -LiteralPath $root
try {
    $node=Get-Command node -CommandType Application -ErrorAction Stop | Select-Object -First 1
    $version=& $node.Source -p 'process.versions.node'
    if($LASTEXITCODE -ne 0 -or [version]$version -lt [version]'24.12.0'){
        throw 'Node.js 24.12 or newer is required. Install current Node.js LTS.'
    }
    Write-Host "Node.js $version detected."
    if(!$SkipTests){
        & $node.Source --test (Join-Path $root 'tools/smoke-test.ts')
        if($LASTEXITCODE){throw 'Native smoke tests failed'}
    }
    if($Developer){
        $npm=Get-Command npm.cmd -CommandType Application -ErrorAction Stop | Select-Object -First 1
        & $npm.Source ci --no-audit --no-fund
        if($LASTEXITCODE){throw 'Optional developer dependencies failed to install'}
        & $npm.Source run build
        if($LASTEXITCODE){throw 'TypeScript check failed'}
        if(!$SkipTests){ & $npm.Source test; if($LASTEXITCODE){throw 'Developer test suite failed'} }
    }
    Write-Host 'Local toolkit ready. No npm packages required for normal desktop use.'
    if($OpenViewer){ & (Join-Path $root 'Run.ps1') }
} finally {Pop-Location}
