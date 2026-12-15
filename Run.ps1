#Requires -Version 7.0
[CmdletBinding()]
param([string]$Flow)
$ErrorActionPreference='Stop'
$viewer=Join-Path $PSScriptRoot 'scripts/Open-FloViewer.ps1'
if($Flow){
    $path=(Resolve-Path -LiteralPath $Flow).Path
    & $viewer -Flow $path
}else{
    & $viewer
}
