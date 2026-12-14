#Requires -Version 7.0
<#
.SYNOPSIS
  Fix a blank screen when opening the offline AutomateWebBuilder HTML file.
.DESCRIPTION
  The pinned upstream build-singlefile.mjs passes inline CSS/JS as a string
  replacement into String.replace(). JavaScript replacement sequences such as
  $& are expanded, corrupting the bundle into invalid HTML tokens. A callback
  replacement preserves the original text. The checked-in patch is applied
  only when needed, so repeated runs are safe.
.EXAMPLE
  pwsh -NoProfile -ExecutionPolicy Bypass -File .\scripts\Repair-AutomateWebBuilder-VisualEditor.ps1 -OpenEditor
#>
[CmdletBinding()]
param(
    [string]$UpstreamDirectory = (Join-Path ([Environment]::GetFolderPath('Desktop')) 'AutomateWebBuilder'),
    [switch]$OpenEditor,
    [switch]$NoBuild
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false

$root = [IO.Path]::GetFullPath($UpstreamDirectory)
$buildScript = Join-Path $root 'scripts\build-singlefile.mjs'
if (-not (Test-Path -LiteralPath $buildScript -PathType Leaf)) {
    throw "Upstream build script not found: $buildScript"
}
$fixPatch = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\patches\automatewebbuilder-offline-html-replacement-fix.patch'))
if (-not (Test-Path -LiteralPath $fixPatch -PathType Leaf)) {
    throw "Offline HTML fix patch not found: $fixPatch"
}
if (-not (Get-Command git.exe -ErrorAction SilentlyContinue)) {
    throw 'Git for Windows is required to validate and apply the offline HTML repair.'
}

# A reverse-check succeeds only when both exact upstream corrections are present.
# Unlike a substring replacement, this cannot create repeated "() =>" callbacks.
& git.exe -C $root apply --reverse --check $fixPatch 2>$null
if ($LASTEXITCODE -eq 0) {
    Write-Host 'Offline HTML fix already applied; no changes needed.'
} else {
    & git.exe -C $root apply --check $fixPatch 2>$null
    if ($LASTEXITCODE -ne 0) {
        throw 'Offline HTML patch is neither cleanly applicable nor fully applied. Review scripts/build-singlefile.mjs; no changes were made.'
    }
    $backup = "$buildScript.bak"
    if (-not (Test-Path -LiteralPath $backup -PathType Leaf)) {
        Copy-Item -LiteralPath $buildScript -Destination $backup
    }
    & git.exe -C $root apply $fixPatch
    if ($LASTEXITCODE -ne 0) { throw 'Applying the offline HTML patch failed.' }
    Write-Host "Patched: $buildScript" -ForegroundColor Green
}

& git.exe -C $root apply --reverse --check $fixPatch 2>$null
if ($LASTEXITCODE -ne 0) {
    throw 'The offline HTML patch did not validate after repair.'
}

if ($NoBuild) { return }

if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) { throw 'Node.js/npm is not installed or not in PATH.' }
if (-not (Get-Command node.exe -ErrorAction SilentlyContinue)) { throw 'Node.js is not installed or not in PATH.' }

Push-Location -LiteralPath $root
try {
    & npm.cmd run build:single
    if ($LASTEXITCODE -ne 0) { throw "HTML build failed (exit code $LASTEXITCODE)." }

    $htmlPath = Join-Path $root 'dist\automate-web-builder.html'
    if (-not (Test-Path -LiteralPath $htmlPath -PathType Leaf)) { throw "Missing HTML: $htmlPath" }
    $html = [IO.File]::ReadAllText($htmlPath)
    if ($html.Length -lt 200000) { throw 'Unexpectedly small HTML file.' }
    $rootStart = $html.IndexOf('<div id="root">', [StringComparison]::Ordinal)
    if ($rootStart -lt 0) { throw 'React root not found.' }
    $jsStart = $html.IndexOf('<script>', $rootStart, [StringComparison]::Ordinal)
    $jsEnd = $html.LastIndexOf('</script>', [StringComparison]::Ordinal)
    if ($jsStart -lt 0 -or $jsEnd -le $jsStart) { throw 'Embedded JavaScript not found.' }
    $js = $html.Substring($jsStart + 8, $jsEnd - $jsStart - 8)
    if ($js.Contains('</body>') -or [regex]::Matches($html, '</body>').Count -ne 1) {
        throw 'The generated HTML still contains corrupted closing-body text.'
    }
    $temp = Join-Path ([IO.Path]::GetTempPath()) ('awb-js-' + [guid]::NewGuid().ToString('N') + '.cjs')
    try {
        [IO.File]::WriteAllText($temp, $js, ([System.Text.UTF8Encoding]::new($false)))
        & node.exe --check $temp
        if ($LASTEXITCODE -ne 0) { throw 'Generated JavaScript failed syntax validation.' }
    } finally {
        Remove-Item -LiteralPath $temp -ErrorAction SilentlyContinue
    }

    Write-Host "SUCCESS: Fixed visual editor: $htmlPath" -ForegroundColor Green
    if ($OpenEditor) { Invoke-Item -LiteralPath $htmlPath }
} finally {
    Pop-Location
}
