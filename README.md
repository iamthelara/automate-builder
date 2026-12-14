# Automate Builder — Windows setup and visual Automate flow editor

[![Windows setup CI](https://github.com/iamthelara/automate-builder/actions/workflows/windows-ci.yml/badge.svg)](https://github.com/iamthelara/automate-builder/actions/workflows/windows-ci.yml)

Windows compatibility and setup helpers for the upstream [SMUsamaShah/AutomateWebBuilder](https://github.com/SMUsamaShah/AutomateWebBuilder) project. The upstream application provides a **browser-based graphical editor for LlamaLab Automate `.flo` files**, plus a native file codec, lint and block-inspection commands.

**The actual visual editor is in the upstream repository, not copied into this one.** This repository contains the Windows patch, a PowerShell installer, and reproducible setup instructions.

## Start here

**[Full Windows setup, required tools, browser visual editor, offline HTML, and troubleshooting](docs/WINDOWS-SETUP-VISUAL-EDITOR.md)**

**[Quick start and manual build commands](BUILDING.md)**

### Required on Windows

- Git for Windows: https://git-scm.com/download/win
- Node.js with npm: https://nodejs.org/en/download
- PowerShell 7: https://github.com/PowerShell/PowerShell/releases
- Firefox / Chrome / Edge for the visual flowchart canvas

No Android Studio, ADB, Java, Python, Docker, or VPS is required for normal use.

### Install and build offline graphical editor

```powershell
$desktop = [Environment]::GetFolderPath('Desktop')
git clone https://github.com/iamthelara/automate-builder.git "$desktop\automate-builder"
pwsh -NoProfile -ExecutionPolicy Bypass -File "$desktop\automate-builder\scripts\Setup-AutomateWebBuilder.ps1" -OpenEditor
```

This uses a separately downloaded copy of the upstream application at a **tested pinned commit**. Existing checkout changes are not force-reset. The HTML output is `Desktop\AutomateWebBuilder\dist\automate-web-builder.html` and works offline once built.

### Use live local browser UI instead

```powershell
cd "$HOME\Desktop\AutomateWebBuilder"
npm.cmd run dev
```

Open Vite's Local URL, usually http://localhost:5173/.

**No-install option:** the upstream author also provides https://xosh.org/AutomateWebBuilder/ for browsing and editing flows entirely in your browser.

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


### Blank page after building the offline HTML?

The pinned upstream single-file packager can corrupt embedded React JavaScript when it expands literal `$&` sequences in its replacement strings. This is why a build can report success and still show a blank browser window.

The installer now fixes this automatically. Existing installations can run the repair helper:

```powershell
$repo = "$HOME\Desktop\smartorganizer-flo-builder"
git -C $repo pull --ff-only origin main
pwsh -NoProfile -ExecutionPolicy Bypass -File "$repo\scripts\Repair-AutomateWebBuilder-VisualEditor.ps1" -OpenEditor
```

Use `$HOME\Desktop\automate-builder` instead if that is your local tooling folder. This helper rebuilds the offline HTML and validates its embedded JavaScript. The local Vite editor (`npm.cmd run dev`) is unaffected.


The repair helper checks the committed patch with Git before applying it. Running the helper or installer repeatedly does not add duplicate callbacks. **Both patches are applied before `npm ci`**; the offline bundle is syntax-checked after building. See the [Windows CI workflow](.github/workflows/windows-ci.yml) for automated regression coverage. This is not a substitute for Android runtime testing.
