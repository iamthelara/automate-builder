# Windows setup and browser visual editor — Automate Builder

**Updated 14 December 2026.** This guide is for **Windows 10/11 with PowerShell 7**. It installs the original **SMUsamaShah/AutomateWebBuilder** locally, applies this repository's Windows compatibility and offline HTML patches, and shows how to open and edit Android Automate `.flo` files in a desktop browser.

## Repository layout

| Repository | Purpose |
| --- | --- |
| [iamthelara/automate-builder](https://github.com/iamthelara/automate-builder) | **This repository.** Windows compatibility patch, installer, and documentation only. It does not vendor the upstream visual editor. |
| [SMUsamaShah/AutomateWebBuilder](https://github.com/SMUsamaShah/AutomateWebBuilder) | **Upstream application.** Visual canvas, native `.flo` reader/writer, CLI, React/Vite frontend, and block catalogue. |
| [iamthelara/smartorganizer-automate](https://github.com/iamthelara/smartorganizer-automate) | **Separate flow project.** SmartOrganizer native flows, source archives, and releases. |

Keep `automate-builder` and `AutomateWebBuilder` in **separate directories**. An Automate flow is not a Windows executable; the editor does **not** run Automate flows on your PC.

## Required tools

| Tool | Required? | Why | Download |
| --- | --- | --- | --- |
| **Git for Windows** | Yes for local checkout | Clone repositories, switch to the pinned commit, apply patch | https://git-scm.com/download/win |
| **Node.js and npm** | Yes to install/build/run locally | Node.js **26 LTS** recommended; Windows CI also checks Node.js 24. Use bundled npm (`npm.cmd`). | https://nodejs.org/en/download |
| **PowerShell 7** | Yes for the provided setup script | Runs the Windows automation and displays diagnostics | https://github.com/PowerShell/PowerShell/releases |
| **Firefox / Chrome / Edge** | Yes for graphical UI | Displays the browser-based editor | Existing browser |
| **LlamaLab Automate on Android** | Only for device import/testing | Executes the `.flo` on Android | https://llamalab.com/automate/ |
| **Your own Automate APK** | Optional | Extracts official block icon font for prettier icons | Obtain from your own device/build only |

**Not required:** Android Studio, Java/JDK, Python, ADB, Docker, or a VPS. Those are only necessary for separate advanced workflows.

In PowerShell 7, verify your prerequisites:

```powershell
git --version
node --version
npm.cmd --version
$PSVersionTable.PSVersion
```

If a command is not found after installation, reopen PowerShell. On Windows use **`npm.cmd`** in these instructions; this avoids confusion with PowerShell's `npm.ps1` execution-policy rules.

## No-install option

The upstream project hosts a live visual editor at:

**https://xosh.org/AutomateWebBuilder/**

Open it in a desktop browser; choose **Open/Import FLO** (wording may vary), select your `.flo`, then use the block canvas. The upstream author states that flow files are read and saved in your browser, not uploaded to a server. This hosted site is maintained by the upstream project, not by `iamthelara`.

For a fully local/offline editor, follow the remaining steps.

## Choose your local installation or maintenance procedure

Run the relevant command in **PowerShell 7**. Each procedure is independent; there is no need to execute all of them. The default folder name for this repository is now **automate-builder**, not smartorganizer-flo-builder.

### 1. Fresh installation

Use this once on a new PC or after deliberately removing both local checkouts. Before deleting anything, back up unpublished flows, custom scripts, and uncommitted work. A new clone will not restore local-only files.

```powershell
$desktop = [Environment]::GetFolderPath('Desktop')
$repo = Join-Path $desktop 'automate-builder'

git clone https://github.com/iamthelara/automate-builder.git $repo
if ($LASTEXITCODE -ne 0) { throw 'Git clone failed. If the folder already exists, use the update command instead.' }

pwsh -NoProfile -ExecutionPolicy Bypass -File "$repo\scripts\Setup-AutomateWebBuilder.ps1" -OpenEditor
if ($LASTEXITCODE -ne 0) { throw 'Setup failed. Review the output above.' }
```

The setup helper:

1. Clones or reuses the upstream application at `Desktop\AutomateWebBuilder`.
2. Checks out pinned upstream commit `140979dca519196a8d04ced7dfa206d123aeb81d`.
3. Applies both compatibility patches **before** `npm.cmd ci`, skipping patches that are already applied.
4. Installs locked dependencies, regenerates the block index and statistics, and runs upstream tests.
5. Builds the self-contained HTML, validates its embedded JavaScript, and opens it in the default browser.

The expected directory layout is:

```text
Desktop/
├── automate-builder/
│   ├── scripts/
│   ├── patches/
│   └── docs/
└── AutomateWebBuilder/
    ├── src/
    ├── node_modules/
    └── dist/
        └── automate-web-builder.html
```

The installer refuses unrelated directories and refuses to switch a dirty upstream checkout to another revision. It does not force-reset your changes. If the tooling folder already exists, use procedure 2 instead of cloning again.

### 2. Full update and rebuild

Use when this tooling repository has updates, dependencies need reinstalling, or you want to rerun the tests. This is also the normal recovery command for an incomplete installation. It assumes the tooling repository has already been cloned on its `main` branch.

```powershell
$repo = Join-Path ([Environment]::GetFolderPath('Desktop')) 'automate-builder'

git -C $repo pull --ff-only origin main
if ($LASTEXITCODE -ne 0) { throw 'GitHub update failed. Resolve local changes before retrying.' }

pwsh -NoProfile -ExecutionPolicy Bypass -File "$repo\scripts\Setup-AutomateWebBuilder.ps1" -OpenEditor
if ($LASTEXITCODE -ne 0) { throw 'Setup failed. Review the output above.' }
```

This pulls the latest tooling changes, reapplies the pinned patches if needed, runs `npm ci` and tests, rebuilds the offline editor and opens it. It does **not** upgrade the upstream application to an arbitrary latest commit. No separate repair command is necessary after successful setup.

### 3. Repair or rebuild offline HTML

Use when the upstream checkout and its dependencies are already installed, but the offline editor needs rebuilding or opens to a blank page.

```powershell
$repo = Join-Path ([Environment]::GetFolderPath('Desktop')) 'automate-builder'

git -C $repo pull --ff-only origin main
if ($LASTEXITCODE -ne 0) { throw 'GitHub update failed. Resolve local changes before retrying.' }

pwsh -NoProfile -ExecutionPolicy Bypass -File "$repo\scripts\Repair-AutomateWebBuilder-VisualEditor.ps1" -OpenEditor
if ($LASTEXITCODE -ne 0) { throw 'Repair failed. Review the output above.' }
```

This is faster than a full setup: it updates the tooling, checks the offline patch, rebuilds and validates the HTML, then opens it. It does **not** reinstall dependencies, regenerate the block index, run the test suite, or apply the Windows compatibility patch. If dependencies are missing or the full setup was never completed, use procedure 2.

The pinned upstream bundler originally expanded literal `$&` inside embedded JavaScript, producing invalid HTML. The repair helper uses forward/reverse Git patch checks and refuses partially patched source rather than duplicating callbacks.

### 4. Open the editor

**Offline (recommended for normal use):** open the existing HTML without rebuilding, reinstalling or starting a server.

```powershell
$builder = Join-Path ([Environment]::GetFolderPath('Desktop')) 'AutomateWebBuilder'
Invoke-Item -LiteralPath (Join-Path $builder 'dist\automate-web-builder.html')
```

After the first successful build, the file can be opened directly in File Explorer as well. No Node.js process or internet connection is needed to open the existing standalone file.

**Live development mode:** use this alternative when modifying the upstream editor source or when diagnosing a browser issue.

```powershell
$builder = Join-Path ([Environment]::GetFolderPath('Desktop')) 'AutomateWebBuilder'
Set-Location -LiteralPath $builder
npm.cmd run dev
```

Open the Local URL printed by Vite (normally http://localhost:5173/). Keep the terminal open; press Ctrl+C to stop the server. There is no need to run the offline command as well.

### Optional: custom upstream location

If you install the upstream application outside the Desktop, supply the same `-UpstreamDirectory` to setup and repair, and adjust the open commands to match. For example, after cloning the tooling repository:

```powershell
$repo = Join-Path ([Environment]::GetFolderPath('Desktop')) 'automate-builder'
pwsh -NoProfile -ExecutionPolicy Bypass -File "$repo\scripts\Setup-AutomateWebBuilder.ps1" -UpstreamDirectory "D:\Tools\AutomateWebBuilder" -OpenEditor
```

### Existing installations with the old tooling folder name

If your local folder is still `smartorganizer-flo-builder`, there is no requirement to delete it. Back up local changes, close editors and shells using the folder, and rename it to `automate-builder` if desired. Do not rename over an existing folder. Update the remote URL once if it still points to the old repository name:

```powershell
$repo = Join-Path ([Environment]::GetFolderPath('Desktop')) 'automate-builder'
git -C $repo remote set-url origin https://github.com/iamthelara/automate-builder.git
if ($LASTEXITCODE -ne 0) { throw 'Remote update failed.' }
```

If retaining the old folder name, substitute it for `automate-builder` in the tooling paths above. The upstream folder remains `AutomateWebBuilder`.

## Use the flowchart editor

1. **Import:** Open the visual editor and choose to open a native `.flo` file, e.g. `SmartOrganizer-v3.7.9.flo`.
2. **Navigate:** Scroll to zoom; drag the blank canvas to pan; use the fit-to-screen button to see the whole flow.
3. **Inspect:** Click a block. Its arguments appear in the right-hand panel.
4. **Add blocks:** Drag a block from the left catalogue onto the canvas.
5. **Connect blocks:** Drag from an output port to another block, or click the output port then the destination.
6. **Edit expressions:** Confirm by clicking away or pressing **Ctrl+Enter**. **Esc** cancels an unconfirmed field edit.
7. **Save/Export FLO:** Save a **new filename** and import the result into Automate on your phone for testing.

**Protect your original file.** The editor has no general undo; reopen the original if a change went wrong. A native FLO round trip can preserve the full object graph; **JSON export/import is not a lossless substitute** for editing complex expressions.

## Native FLO inspection and development CLI

Run commands from `Desktop\AutomateWebBuilder`:

```powershell
npm.cmd run blocks -- --id 1054
npm.cmd run blocks -- wifi
npm.cmd run explain -- "$HOME\Downloads\SmartOrganizer-v3.7.9.flo"
npm.cmd run lint -- "$HOME\Downloads\SmartOrganizer-v3.7.9.flo"
```

- `blocks` looks up ports and fields for a block ID (e.g., Dialog input 1054).
- `explain` gives a textual overview of an existing native flow.
- `lint` reports static issues and likely Android runtime failures.
- `npm.cmd test` reruns the upstream automated suite.
- For programmatic changes, consult [upstream docs/LLM-GUIDE.md](https://github.com/SMUsamaShah/AutomateWebBuilder/blob/claude/awesome-clarke-exzlbg/docs/LLM-GUIDE.md).

**Static parsing, lint and SHA-256 are not proof that a flow will work on Android.** Test with disposable files, verify dialogs and exclusions, and review the destination/Undo journal before moving important files.

## Optional: real Automate block icons

The upstream project does not redistribute the LlamaLab icon font. Without it the editor draws block-name initials; the canvas still functions.

If you personally have an authorized copy of the Automate APK, you may extract its icon assets locally:

```powershell
$builder = Join-Path ([Environment]::GetFolderPath('Desktop')) 'AutomateWebBuilder'
Set-Location -LiteralPath $builder
node scripts/extract-apk-assets.mjs "C:\Path\To\Your\Automate.apk"
if ($LASTEXITCODE -ne 0) { throw 'Asset extraction failed.' }
```

After extracting the assets, use procedure 3 to rebuild and validate the offline HTML. Do **not** commit or redistribute the extracted font/APK in the GitHub repositories.

## Troubleshooting

| Symptom | What to do |
| --- | --- |
| `git`, `node` or `npm.cmd` not found | Install prerequisites, reopen PowerShell, rerun version checks. |
| PowerShell blocks `npm.ps1` | Use `npm.cmd`, as shown. |
| Windows patch says it does not apply | Confirm pinned upstream commit; do not force-apply a patch to a different checkout. |
| Existing upstream folder contains uncommitted changes | Keep a backup; the setup script intentionally will not discard them during checkout. |
| `npm test` reports stale `docs/STATS.md` | Run `npm.cmd run docs:stats` then `npm.cmd test`. |
| Browser says localhost refused connection | Start `npm.cmd run dev` and open the actual URL printed by Vite. |
| `dist` has no single HTML | Use [procedure 3](#3-repair-or-rebuild-offline-html) if setup completed; otherwise use [procedure 2](#2-full-update-and-rebuild). |
| Repeated setup causes a blank page | Use [procedure 3](#3-repair-or-rebuild-offline-html); the helper checks Git patch state before changing source. |
| Icons appear as initials | Optional font not installed; this is normal. |
| Imported FLO shows parsing error | Save original, verify version/tool compatibility and run `npm.cmd run lint -- PATH`; do not resave if the editor refuses a safe round trip. |
| An Android flow fails despite a valid FLO | Static verification cannot replace real Android tests, especially storage permissions and dialogs. |

## Attribution

The browser editor, codec, block schema, and React/Vite frontend are created by **[SMUsamaShah](https://github.com/SMUsamaShah)**. This repository provides Windows compatibility tooling and setup guidance; it is **not** a fork or a redistribution of the full upstream application. Upstream code is MIT licensed. Automate and its icons belong to LlamaLab.


## Windows CI and repeat-install checks

[Windows CI run #1](https://github.com/iamthelara/automate-builder/actions/runs/49237359705) passed both Node.js 24 and Node.js 26/npm 12 jobs, including fresh setup, upstream tests, offline HTML validation and repeated repair/setup. [See the latest workflow runs](https://github.com/iamthelara/automate-builder/actions/workflows/windows-ci.yml) for current status. GitHub-hosted Windows runner checks are not separate Windows 10/11 desktop browser tests and do not verify execution of flows on Android.
