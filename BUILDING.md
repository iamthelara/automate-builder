# Install, restore and run AutomateWebBuilder on Windows

**For the complete tutorial, see [Windows Setup + Visual Editor](docs/WINDOWS-SETUP-VISUAL-EDITOR.md).**

**Recommended:** Node.js **26 LTS** with its bundled npm; Windows CI also covers Node.js **24 LTS**. Use PowerShell 7, Git for Windows and `npm.cmd`.

This repository contains **Windows compatibility tooling only**. The actual browser flowchart editor, native `.flo` codec and CLI are maintained by [SMUsamaShah/AutomateWebBuilder](https://github.com/SMUsamaShah/AutomateWebBuilder).

## Normal installation and maintenance

Use the [complete Windows installation guide](docs/WINDOWS-SETUP-VISUAL-EDITOR.md) for fresh installation, full updates, repair-only builds and opening the editor. The automated installer is recommended; do not run the manual sequence below in addition to a successful automated setup.

### Manual reproducibility commands

For a new upstream checkout only, run these commands after cloning this **tooling** repository into `Desktop\automate-builder`. Stop if any command fails. This is an advanced alternative to the automated installer, not a second required installation.

```powershell
$desktop = [Environment]::GetFolderPath('Desktop')
$upstream = Join-Path $desktop 'AutomateWebBuilder'
$tools = Join-Path $desktop 'automate-builder'
git clone https://github.com/SMUsamaShah/AutomateWebBuilder.git $upstream
git -C $upstream checkout --detach 140979dca519196a8d04ced7dfa206d123aeb81d
# Apply the npm approval configuration and Windows test fix BEFORE installing.
git -C $upstream apply "$tools\patches\automatewebbuilder-windows-compatibility.patch"
# Apply the offline bundler fix BEFORE building the single HTML file.
git -C $upstream apply "$tools\patches\automatewebbuilder-offline-html-replacement-fix.patch"
Set-Location $upstream
npm.cmd ci
npm.cmd run blocks -- --write-index
npm.cmd run docs:stats
npm.cmd test
pwsh -NoProfile -ExecutionPolicy Bypass -File "$tools\scripts\Repair-AutomateWebBuilder-VisualEditor.ps1" -UpstreamDirectory $upstream

```
The prior recorded Windows test result (103 passed, 8 skipped) is **historical**; it is not a claim that a fresh local installation or a user's FLO has been independently tested.

SmartOrganizer source code and native flow releases are separate: [iamthelara/smartorganizer-automate](https://github.com/iamthelara/smartorganizer-automate).

## Repair a blank offline editor

See [procedure 3 in the installation guide](docs/WINDOWS-SETUP-VISUAL-EDITOR.md#3-repair-or-rebuild-offline-html). The repair helper uses forward/reverse Git patch checks and validates the generated JavaScript with Node. If dependencies are missing, use the full update and rebuild procedure instead.

## Automated Windows verification

[Windows CI](.github/workflows/windows-ci.yml) runs an actual first-time installation, the upstream tests, an offline HTML build, and a second installation on Windows with Node.js 24 and 26. Check the workflow status for the result; a green badge does not prove that exported `.flo` files run on Android.
