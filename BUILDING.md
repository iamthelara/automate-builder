# Install, restore and run AutomateWebBuilder on Windows

**For the complete tutorial, see [Windows Setup + Visual Editor](docs/WINDOWS-SETUP-VISUAL-EDITOR.md).**

**Recommended:** Node.js **26 LTS** with its bundled npm; Windows CI also covers Node.js **24 LTS**. Use PowerShell 7, Git for Windows and `npm.cmd`.

This repository contains **Windows compatibility tooling only**. The actual browser flowchart editor, native `.flo` codec and CLI are maintained by [SMUsamaShah/AutomateWebBuilder](https://github.com/SMUsamaShah/AutomateWebBuilder).

## Quick setup (PowerShell 7)

Install **Git for Windows** and **Node.js with npm** first. Then:

```powershell
$desktop = [Environment]::GetFolderPath('Desktop')
git clone https://github.com/iamthelara/automate-builder.git "$desktop\automate-builder"
pwsh -NoProfile -ExecutionPolicy Bypass -File "$desktop\automate-builder\scripts\Setup-AutomateWebBuilder.ps1"
```

If this repository is already cloned, skip `git clone` and run the setup script from your existing folder.

The script checks out upstream commit `140979dca519196a8d04ced7dfa206d123aeb81d`, applies **both patches before** `npm ci`, regenerates docs, runs upstream tests, and produces and syntax-validates `Desktop\AutomateWebBuilder\dist\automate-web-builder.html`. It is safe to rerun without duplicating the offline HTML fix. It refuses destructive checkout or patch operations.

### Start visual browser editor

```powershell
cd "$HOME\Desktop\AutomateWebBuilder"
npm.cmd run dev
```

Open the Local URL shown by Vite (usually **http://localhost:5173/**). Or open the offline build from **`dist\automate-web-builder.html`** directly, without a server.

### Manual reproducibility commands

For a new upstream checkout, run these commands after cloning this **tooling** repository into Desktop\automate-builder:

```powershell
$upstream = "$HOME\Desktop\AutomateWebBuilder"
$tools = "$HOME\Desktop\automate-builder"  # Or Desktop\smartorganizer-flo-builder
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

The original pinned upstream single-file HTML packager expands `$&` inside minified JavaScript, generating invalid `</body>` fragments. The setup script now automatically runs `scripts/Repair-AutomateWebBuilder-VisualEditor.ps1` before opening the offline editor. The helper uses Git's reverse/forward patch checks, so it cannot add duplicate `() =>` callbacks. It runs `node --check` on the generated JavaScript.

For a previously built blank HTML:

```powershell
$tools = "$HOME\Desktop\automate-builder"  # Or the older smartorganizer-flo-builder folder
pwsh -NoProfile -ExecutionPolicy Bypass -File "$tools\scripts\Repair-AutomateWebBuilder-VisualEditor.ps1" -OpenEditor
```

## Automated Windows verification

[Windows CI](.github/workflows/windows-ci.yml) runs an actual first-time installation, the upstream tests, an offline HTML build, and a second installation on Windows with Node.js 24 and 26. Check the workflow status for the result; a green badge does not prove that exported `.flo` files run on Android.
