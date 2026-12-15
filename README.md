# Automate Builder

A self-contained Windows desktop FLO editor and developer toolkit for LlamaLab Automate. Native FLO codec, schema data, expression parser, graph editor and diagnostics are included in this repository. No external builder checkout, browser, server, APK extraction or npm installation is required for normal use.

## Requirements

- Windows 10 or 11.
- PowerShell 7.
- Node.js **24.12 or newer** (24 LTS recommended; 26 supported subject to CI).
- Git for cloning and updating. Alternatively download the repository ZIP and extract it.

No administrator access is required to run the editor. No files are sent to an external service.

## Fresh installation

Open PowerShell 7:

```powershell
$repo = Join-Path ([Environment]::GetFolderPath('Desktop')) 'automate-builder'
git clone https://github.com/iamthelara/automate-builder.git $repo
pwsh -NoProfile -ExecutionPolicy Bypass -File "$repo\scripts\Setup.ps1" -OpenViewer
```

Setup checks Node.js and runs standalone native smoke tests, then opens the editor. It does not install npm packages unless explicitly requested.

## Update

Close the editor first:

```powershell
$repo = Join-Path ([Environment]::GetFolderPath('Desktop')) 'automate-builder'
git -C $repo pull --ff-only origin main
pwsh -NoProfile -ExecutionPolicy Bypass -File "$repo\scripts\Setup.ps1" -OpenViewer
```

## Run

```powershell
$repo = Join-Path ([Environment]::GetFolderPath('Desktop')) 'automate-builder'
pwsh -NoProfile -ExecutionPolicy Bypass -File "$repo\Run.ps1"
```

Pass `-Flow "C:\path\example.flo"` to open a flow directly. The existing `scripts/Open-FloViewer.ps1` command remains supported.

## Desktop editor

| Action | Control |
| --- | --- |
| Create/open | New FLO / Open FLO (Ctrl+N / Ctrl+O) |
| Save | Save / Save As (Ctrl+S / Ctrl+Shift+S) |
| JSON | Import JSON / Export JSON, adjacent in toolbar |
| Add/edit | Ctrl+B, double-click a block or F2 |
| Delete/connect/disconnect | Edit menu; click output port then target to connect |
| Move block | Shift-drag in normal mode |
| Navigate | Hand / Pan mode, middle-mouse drag, wheel zoom, Fit, 100% |
| Undo/redo | Ctrl+Z / Ctrl+Y |
| Problems | Single-click a warning/error or press Enter to locate its block |
| Debug | Debug log tab, copy/export |
| Appearance | Light and dark modes, native grid positions, rounded cards and orthogonal connection lanes |

The renderer reserves independent areas for titles, argument previews, IDs and issue markers. Port labels remain outside the caption area. Flow coordinates and native connectivity are preserved; routing and fallback symbols are approximations of Android's interface, not its proprietary rendering implementation. No external icon font is required.

## File safety

Edit operations use temporary native snapshots. Save As is recommended for initial testing; overwriting creates a timestamped backup. Export readable JSON for inspection or generation, or choose **File > Export lossless native backup JSON** to preserve original native bytes. Readable JSON is not a lossless format. Unsupported fields remain unchanged or are rejected rather than silently converted. Static diagnostics and native round-trip checks do not guarantee Android runtime behaviour. Keep private flows and debug logs local.

## Developer commands

Run in the repository root with Node.js 24.12 or newer:

```powershell
node --test tools/smoke-test.ts
node tools/view-flow.ts "C:\path\flow.flo"
node tools/explain-flow.ts "C:\path\flow.flo"
node tools/lint-flow.ts "C:\path\flow.flo"
node tools/blocks.ts --all
```

The native API is in src/flo/. Use explicit .ts extensions in relative imports for Node's built-in TypeScript support. Optional legacy build scripts, TypeScript type checks and the full regression suite still use developer-only npm packages; install those only when needed:

```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File .\scripts\Setup.ps1 -Developer
```

See [BUILDING.md](BUILDING.md) for compatibility and development details. SmartOrganizer sources are maintained separately in [smartorganizer-automate](https://github.com/iamthelara/smartorganizer-automate).

## Credits and license

See [CREDITS.md](CREDITS.md) and [third-party MIT notice](LICENSES/third-party-MIT.txt). Unofficial; not affiliated with LlamaLab.
