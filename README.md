# Automate Builder — Windows setup and visual Automate flow editor

[![Windows setup CI](https://github.com/iamthelara/automate-builder/actions/workflows/windows-ci.yml/badge.svg)](https://github.com/iamthelara/automate-builder/actions/workflows/windows-ci.yml)

Windows compatibility and setup helpers for the upstream [SMUsamaShah/AutomateWebBuilder](https://github.com/SMUsamaShah/AutomateWebBuilder) project. The upstream application provides a **browser-based graphical editor for LlamaLab Automate `.flo` files**, plus a native file codec, lint and block-inspection commands.

**The actual visual editor is in the upstream repository, not copied into this one.** This repository contains the Windows patch, a PowerShell installer, and reproducible setup instructions.

## Installation guide — Windows 10/11

**[Complete step-by-step installation and usage guide](docs/WINDOWS-SETUP-VISUAL-EDITOR.md)** · [Advanced manual build](BUILDING.md)

### Required tools

- [Git for Windows](https://git-scm.com/download/win)
- [Node.js with npm](https://nodejs.org/en/download) (Node.js 24 or 26; both tested by Windows CI)
- [PowerShell 7](https://github.com/PowerShell/PowerShell/releases)
- Firefox, Chrome or Edge

No Android Studio, ADB, Java, Python, Docker or VPS is required for normal use.

### Quick start — fresh installation

Run in PowerShell 7 after installing the prerequisites:

```powershell
$desktop = [Environment]::GetFolderPath('Desktop')
$repo = Join-Path $desktop 'automate-builder'

git clone https://github.com/iamthelara/automate-builder.git $repo
if ($LASTEXITCODE -ne 0) { throw 'Git clone failed. If the folder already exists, use the update command instead.' }

pwsh -NoProfile -ExecutionPolicy Bypass -File "$repo\scripts\Setup-AutomateWebBuilder.ps1" -OpenEditor
if ($LASTEXITCODE -ne 0) { throw 'Setup failed. Review the output above.' }
```

The installer creates two separate Desktop folders: `automate-builder` (this tooling repository) and `AutomateWebBuilder` (the pinned upstream application). It applies both patches before installing dependencies, runs tests, builds and validates the offline HTML, and opens it.

### Choose the command you need

| What you want to do | Command |
| --- | --- |
| Install from scratch | [1. Fresh installation](docs/WINDOWS-SETUP-VISUAL-EDITOR.md#1-fresh-installation) |
| Update tooling, reinstall dependencies, test and rebuild | [2. Full update and rebuild](docs/WINDOWS-SETUP-VISUAL-EDITOR.md#2-full-update-and-rebuild) |
| Fix a blank offline editor or rebuild only the HTML | [3. Repair or rebuild offline HTML](docs/WINDOWS-SETUP-VISUAL-EDITOR.md#3-repair-or-rebuild-offline-html) |
| Open the editor without reinstalling | [4. Open the editor](docs/WINDOWS-SETUP-VISUAL-EDITOR.md#4-open-the-editor) |

**Do not run all four procedures every time.** A full setup already builds and repairs the offline editor; the repair-only procedure is an alternative when dependencies are already installed. Opening the existing HTML requires neither an update nor a rebuild.

**No-install option:** the upstream author hosts https://xosh.org/AutomateWebBuilder/.

## Repository contents

- [`scripts/Setup-AutomateWebBuilder.ps1`](scripts/Setup-AutomateWebBuilder.ps1) — checked Windows installer + offline visual editor build.
- [`patches/automatewebbuilder-windows-compatibility.patch`](patches/automatewebbuilder-windows-compatibility.patch) — Windows test-run compatibility and npm 12 install-script approvals.
- [`patches/automatewebbuilder-offline-html-replacement-fix.patch`](patches/automatewebbuilder-offline-html-replacement-fix.patch) — two-line single-file bundler fix.
- [`scripts/Repair-AutomateWebBuilder-VisualEditor.ps1`](scripts/Repair-AutomateWebBuilder-VisualEditor.ps1) — repeat-safe patch and offline HTML validation.
- [Windows CI](.github/workflows/windows-ci.yml) — fresh install, tests, offline bundle build, and repeat install on Node.js 24 and 26.
- [`docs/WINDOWS-DEVELOPMENT.md`](docs/WINDOWS-DEVELOPMENT.md) — restoration notes and historical test evidence.
- [`docs/WINDOWS-SETUP-VISUAL-EDITOR.md`](docs/WINDOWS-SETUP-VISUAL-EDITOR.md) — full tutorial.

## Separate SmartOrganizer repository

**[iamthelara/smartorganizer-automate](https://github.com/iamthelara/smartorganizer-automate)** contains SmartOrganizer native flows, source patches, development history and releases. They are deliberately **not** hosted in this Windows tooling repository.

## Attribution and safety

Full AutomateWebBuilder copyright and original work belong to [SMUsamaShah](https://github.com/SMUsamaShah), licensed MIT upstream. This project is an independent compatibility helper, not an official LlamaLab editor.

A structurally valid `.flo` is not necessarily safe to execute on Android; always test storage-moving flows using disposable files.


## Troubleshooting and validation

For a blank offline page, use the [repair-only procedure](docs/WINDOWS-SETUP-VISUAL-EDITOR.md#3-repair-or-rebuild-offline-html). The pinned upstream bundler could expand literal `$&` in replacement strings; both the setup and repair helpers apply the committed fix idempotently and syntax-check the generated JavaScript.

[Windows CI run #1](https://github.com/iamthelara/automate-builder/actions/runs/49237359705) passed fresh and repeated setup on Node.js 24 and Node.js 26 with npm 12. See the badge above for subsequent runs. Windows runner checks do not establish browser interaction or Android runtime compatibility.
