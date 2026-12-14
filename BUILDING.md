# Install, restore and run AutomateWebBuilder on Windows

**For the complete tutorial, see [Windows Setup + Visual Editor](docs/WINDOWS-SETUP-VISUAL-EDITOR.md).**

This repository contains **Windows compatibility tooling only**. The actual browser flowchart editor, native `.flo` codec and CLI are maintained by [SMUsamaShah/AutomateWebBuilder](https://github.com/SMUsamaShah/AutomateWebBuilder).

## Quick setup (PowerShell 7)

Install **Git for Windows** and **Node.js with npm** first. Then:

```powershell
$desktop = [Environment]::GetFolderPath('Desktop')
git clone https://github.com/iamthelara/automate-builder.git "$desktop\automate-builder"
pwsh -NoProfile -ExecutionPolicy Bypass -File "$desktop\automate-builder\scripts\Setup-AutomateWebBuilder.ps1"
```

If this repository is already cloned, skip `git clone` and run the setup script from your existing folder.

The script checks out upstream commit `140979dca519196a8d04ced7dfa206d123aeb81d`, installs packages, applies `patches/automatewebbuilder-windows-compatibility.patch`, regenerates docs, tests the code, and produces `Desktop\AutomateWebBuilder\dist\automate-web-builder.html`. It refuses destructive checkout or patch operations.

### Start visual browser editor

```powershell
cd "$HOME\Desktop\AutomateWebBuilder"
npm.cmd run dev
```

Open the Local URL shown by Vite (usually **http://localhost:5173/**). Or open the offline build from **`dist\automate-web-builder.html`** directly, without a server.

### Manual reproducibility commands

```powershell
git clone https://github.com/SMUsamaShah/AutomateWebBuilder.git "$HOME\Desktop\AutomateWebBuilder"
git -C "$HOME\Desktop\AutomateWebBuilder" checkout --detach 140979dca519196a8d04ced7dfa206d123aeb81d
cd "$HOME\Desktop\AutomateWebBuilder"
npm.cmd ci
git apply "$HOME\Desktop\automate-builder\patches\automatewebbuilder-windows-compatibility.patch"
npm.cmd run blocks -- --write-index
npm.cmd run docs:stats
npm.cmd test
npm.cmd run build:single
```

The prior recorded Windows test result (103 passed, 8 skipped) is **historical**; it is not a claim that a fresh local installation or a user's FLO has been independently tested.

SmartOrganizer source code and native flow releases are separate: [iamthelara/smartorganizer-automate](https://github.com/iamthelara/smartorganizer-automate).

## Repair a blank offline editor

The original pinned upstream single-file HTML packager expands `$&` inside minified JavaScript, generating invalid `</body>` fragments. The setup script now automatically runs `scripts/Repair-AutomateWebBuilder-VisualEditor.ps1` before opening the offline editor. The repair is idempotent and runs `node --check` on the generated JavaScript.

For a previously built blank HTML:

```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File '.\scripts\Repair-AutomateWebBuilder-VisualEditor.ps1' -OpenEditor
```
