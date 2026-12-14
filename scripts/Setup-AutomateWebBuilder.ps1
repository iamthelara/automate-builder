#Requires -Version 7.0
<#
.SYNOPSIS
  Install/restore SMUsamaShah/AutomateWebBuilder on Windows and build its visual editor.
.DESCRIPTION
  Uses the separately owned upstream repository pinned to a tested revision.
  Applies this repository's Windows compatibility patch and builds an offline HTML editor.
  Never downloads an APK or changes any Android flow.
.EXAMPLE
  pwsh -NoProfile -ExecutionPolicy Bypass -File .\scripts\Setup-AutomateWebBuilder.ps1
.EXAMPLE
  pwsh -NoProfile -ExecutionPolicy Bypass -File .\scripts\Setup-AutomateWebBuilder.ps1 -SkipTests -OpenEditor
#>
[CmdletBinding()]
param(
    [string]$UpstreamDirectory = (Join-Path ([Environment]::GetFolderPath('Desktop')) 'AutomateWebBuilder'),
    [switch]$SkipTests,
    [switch]$SkipOfflineBuild,
    [switch]$OpenEditor
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
if ($SkipOfflineBuild -and $OpenEditor) {
    throw 'Cannot use -OpenEditor with -SkipOfflineBuild.'
}

$upstreamUrl = 'https://github.com/SMUsamaShah/AutomateWebBuilder.git'
$testedCommit = '140979dca519196a8d04ced7dfa206d123aeb81d'
$patch = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\patches\automatewebbuilder-windows-compatibility.patch'))
$upstreamDir = [IO.Path]::GetFullPath($UpstreamDirectory)

function Invoke-Checked([string]$Program, [string[]]$Arguments) {
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw ("Command failed (exit {0}): {1} {2}" -f $LASTEXITCODE,$Program,($Arguments -join ' '))
    }
}

foreach ($program in @('git', 'node', 'npm.cmd')) {
    if (-not (Get-Command $program -ErrorAction SilentlyContinue)) {
        throw "Missing '$program'. Install Git for Windows and Node.js LTS before running this script."
    }
}
if (-not (Test-Path -LiteralPath $patch -PathType Leaf)) {
    throw "Windows compatibility patch not found: $patch"
}
Write-Host "Builder checkout: $upstreamDir"
Write-Host "Pinned upstream revision: $testedCommit"

if (Test-Path -LiteralPath $upstreamDir) {
    if (-not (Test-Path (Join-Path $upstreamDir '.git'))) {
        throw "The destination exists but is not a Git checkout; refusing to replace anything: $upstreamDir"
    }
    $origin = (& git -C $upstreamDir remote get-url origin).Trim()
    if ($LASTEXITCODE -ne 0 -or $origin -notmatch '(?i)github\.com[:/]SMUsamaShah/AutomateWebBuilder(?:\.git)?$') {
        throw "Unexpected Git remote: $origin. Refusing to modify an unrelated checkout."
    }
} else {
    $parent = Split-Path -Parent $upstreamDir
    New-Item -ItemType Directory -Force -Path $parent | Out-Null
    # A normal clone is intentional: --no-checkout would make a fresh worktree
    # appear to have deleted files, tripping the non-destructive dirty-tree check.
    Invoke-Checked 'git' @('clone',$upstreamUrl,$upstreamDir)
}

$head = (& git -C $upstreamDir rev-parse HEAD).Trim()
if ($LASTEXITCODE -ne 0 -or $head -ne $testedCommit) {
    $dirty = @(& git -C $upstreamDir status --porcelain)
    if ($LASTEXITCODE -ne 0 -or $dirty.Count -gt 0) {
        throw 'Upstream checkout has local changes or is unreadable. Back it up/clean it before switching revisions; nothing was reset.'
    }
    Invoke-Checked 'git' @('-C',$upstreamDir,'fetch','origin',$testedCommit)
    Invoke-Checked 'git' @('-C',$upstreamDir,'checkout','--detach',$testedCommit)
}

Push-Location -LiteralPath $upstreamDir
try {
    # Apply package.json allowScripts approvals BEFORE npm 12 installs packages.
    & git.exe apply --reverse --check $patch 2>$null
    if ($LASTEXITCODE -eq 0) {
        Write-Host 'Windows compatibility patch already applied.'
    } else {
        & git.exe apply --check $patch 2>$null
        if ($LASTEXITCODE -ne 0) {
            throw 'Cannot apply Windows compatibility patch cleanly. Check your upstream revision and local edits; nothing will be reset.'
        }
        Invoke-Checked 'git.exe' @('apply',$patch)
        Write-Host 'Windows compatibility patch applied.'
    }

    $repair = Join-Path $PSScriptRoot 'Repair-AutomateWebBuilder-VisualEditor.ps1'
    if (-not (Test-Path -LiteralPath $repair -PathType Leaf)) {
        throw "Missing visual editor repair helper: $repair"
    }
    # Patch the single-file bundler before npm installation, even if building is skipped.
    & $repair -UpstreamDirectory $upstreamDir -NoBuild

    Write-Host 'Installing exact locked dependencies...' -ForegroundColor Cyan
    Invoke-Checked 'npm.cmd' @('ci','--no-audit','--no-fund')

    Write-Host 'Regenerating block index and statistics...' -ForegroundColor Cyan
    Invoke-Checked 'npm.cmd' @('run','blocks','--','--write-index')
    Invoke-Checked 'npm.cmd' @('run','docs:stats')

    if (-not $SkipTests) {
        Write-Host 'Running upstream test suite...' -ForegroundColor Cyan
        Invoke-Checked 'npm.cmd' @('test')
    } else {
        Write-Warning 'Test suite skipped by request.'
    }

    if (-not $SkipOfflineBuild) {
        Write-Host 'Repairing and validating self-contained visual editor...' -ForegroundColor Cyan
        & $repair -UpstreamDirectory $upstreamDir -OpenEditor:$OpenEditor
        if (-not $?) { throw 'The visual editor repair/build failed.' }
    }
    Write-Host 'SUCCESS: AutomateWebBuilder is set up.' -ForegroundColor Green
    Write-Host "To run the live browser editor: cd '$upstreamDir'; npm.cmd run dev"
    Write-Host 'Then open the Local URL printed by Vite (normally http://localhost:5173/).'
} finally {
    Pop-Location
}
