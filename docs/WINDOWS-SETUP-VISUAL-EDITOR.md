# Windows setup and browser visual editor — Automate Builder

**Updated 14 December 2026.** This guide is for **Windows 10/11 with PowerShell 7**. It installs the original **SMUsamaShah/AutomateWebBuilder** locally, applies this repository's Windows compatibility patch, and shows how to open and edit Android Automate `.flo` files in a desktop browser.

## 1. Understand the two repositories

| Repository | Purpose |
| --- | --- |
| [iamthelara/automate-builder](https://github.com/iamthelara/automate-builder) | **This repository.** Windows compatibility patch, installer, and documentation only. It does not vendor the upstream visual editor. |
| [SMUsamaShah/AutomateWebBuilder](https://github.com/SMUsamaShah/AutomateWebBuilder) | **Upstream application.** Visual canvas, native `.flo` reader/writer, CLI, React/Vite frontend, and block catalogue. |
| [iamthelara/smartorganizer-automate](https://github.com/iamthelara/smartorganizer-automate) | **Separate flow project.** SmartOrganizer native flows, source archives, and releases. |

Keep `automate-builder` and `AutomateWebBuilder` in **separate directories**. An Automate flow is not a Windows executable; the editor does **not** run Automate flows on your PC.

## 2. Required tools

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

## 3. Easiest option: view a flow without installing anything

The upstream project hosts a live visual editor at:

**https://xosh.org/AutomateWebBuilder/**

Open it in a desktop browser; choose **Open/Import FLO** (wording may vary), select your `.flo`, then use the block canvas. The upstream author states that flow files are read and saved in your browser, not uploaded to a server. This hosted site is maintained by the upstream project, not by `iamthelara`.

For a fully local/offline editor, follow the remaining steps.

## 4. First-time automated local installation

Open **PowerShell 7** and run:

```powershell
$desktop = [Environment]::GetFolderPath('Desktop')
git clone https://github.com/iamthelara/automate-builder.git "$desktop\automate-builder"
pwsh -NoProfile -ExecutionPolicy Bypass -File "$desktop\automate-builder\scripts\Setup-AutomateWebBuilder.ps1"
```

The script:

1. Downloads upstream to `Desktop\AutomateWebBuilder` (or reuses that checkout).
2. Checks out **tested commit `140979dca519196a8d04ced7dfa206d123aeb81d`** rather than silently following future upstream changes.
3. Applies the Windows compatibility patch and the offline HTML repair **before `npm.cmd ci`**; either patch is skipped if already applied.
4. Installs exact locked npm dependencies (including npm 12-approved esbuild install scripts).
5. Regenerates the block index and statistics and runs `npm test`.
6. Executes `npm run build:single` and validates the generated HTML and embedded JavaScript with Node.

**Important:** The script refuses to overwrite an unrelated directory or switch a dirty Git checkout to another commit. A previously recorded Windows run reported **103 passed, 8 skipped**; check the [Windows CI workflow](../.github/workflows/windows-ci.yml) or your new installation logs for current results. Rerunning the installer is supported; the patch is not duplicated.

For a custom upstream destination:

```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File "$desktop\automate-builder\scripts\Setup-AutomateWebBuilder.ps1" -UpstreamDirectory "D:\Tools\AutomateWebBuilder"
```

For an existing local `Desktop\AutomateWebBuilder` checkout, you can reuse it without downloading a second copy. The script checks its origin and revision before applying changes.

### If your tooling repository has the OLD folder name

The repository was renamed from `smartorganizer-flo-builder` to `automate-builder` on GitHub. If your **local** folder is still named `smartorganizer-flo-builder`, you do not need to delete or re-clone it:

```powershell
$old = Join-Path ([Environment]::GetFolderPath('Desktop')) 'smartorganizer-flo-builder'
git -C $old remote set-url origin https://github.com/iamthelara/automate-builder.git
git -C $old pull --ff-only origin main
pwsh -NoProfile -ExecutionPolicy Bypass -File "$old\scripts\Setup-AutomateWebBuilder.ps1"
```

The folder name can remain unchanged, or you may rename it later after closing editors and shells.

## 5. Start the live browser visual editor

```powershell
Set-Location "$HOME\Desktop\AutomateWebBuilder"
npm.cmd run dev
```

Open **http://localhost:5173/** in Firefox, Chrome, or Edge, or use the **Local** address actually printed by Vite if port 5173 is in use. Keep that PowerShell terminal open. **Ctrl+C** stops the local server.

This is a local development server only; your FLO files are processed in the browser.

### Offline single-file visual editor — no server needed

```powershell
Set-Location "$HOME\Desktop\AutomateWebBuilder"
npm.cmd run build:single
Invoke-Item ".\dist\automate-web-builder.html"
```

The automated installer applies the offline bundler fix before this command. **Manual builders must apply both patches first**; see [BUILDING.md](../BUILDING.md). This produces `dist/automate-web-builder.html`, which includes the editor in one HTML document. **After building it, you can open it again later without running Node or Vite.** If the single HTML file fails, run the live dev server and check your browser console.

To rebuild the static-site version for web hosting (not needed for offline use):

```powershell
npm.cmd run build
```

## 6. Use the flowchart editor

1. **Import:** Open the visual editor and choose to open a native `.flo` file, e.g. `SmartOrganizer-v3.7.9.flo`.
2. **Navigate:** Scroll to zoom; drag the blank canvas to pan; use the fit-to-screen button to see the whole flow.
3. **Inspect:** Click a block. Its arguments appear in the right-hand panel.
4. **Add blocks:** Drag a block from the left catalogue onto the canvas.
5. **Connect blocks:** Drag from an output port to another block, or click the output port then the destination.
6. **Edit expressions:** Confirm by clicking away or pressing **Ctrl+Enter**. **Esc** cancels an unconfirmed field edit.
7. **Save/Export FLO:** Save a **new filename** and import the result into Automate on your phone for testing.

**Protect your original file.** The editor has no general undo; reopen the original if a change went wrong. A native FLO round trip can preserve the full object graph; **JSON export/import is not a lossless substitute** for editing complex expressions.

## 7. Native FLO inspection and development CLI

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

## 8. Optional: real Automate block icons

The upstream project does not redistribute the LlamaLab icon font. Without it the editor draws block-name initials; the canvas still functions.

If you personally have an authorized copy of the Automate APK, you may extract its icon assets locally:

```powershell
Set-Location "$HOME\Desktop\AutomateWebBuilder"
node scripts/extract-apk-assets.mjs "C:\Path\To\Your\Automate.apk"
npm.cmd run build:single
```

Do **not** commit or redistribute the extracted font/APK in the GitHub repositories.

## 9. Troubleshooting

| Symptom | What to do |
| --- | --- |
| `git`, `node` or `npm.cmd` not found | Install prerequisites, reopen PowerShell, rerun version checks. |
| PowerShell blocks `npm.ps1` | Use `npm.cmd`, as shown. |
| Windows patch says it does not apply | Confirm pinned upstream commit; do not force-apply a patch to a different checkout. |
| Existing upstream folder contains uncommitted changes | Keep a backup; the setup script intentionally will not discard them during checkout. |
| `npm test` reports stale `docs/STATS.md` | Run `npm.cmd run docs:stats` then `npm.cmd test`. |
| Browser says localhost refused connection | Start `npm.cmd run dev` and open the actual URL printed by Vite. |
| `dist` has no single HTML | Run the repair helper from the tooling repository; it rebuilds and validates the HTML. |
| Repeated setup causes a blank page | Update this repository to the latest `main`; the patched repair helper checks Git patch state before changing source. |
| Icons appear as initials | Optional font not installed; this is normal. |
| Imported FLO shows parsing error | Save original, verify version/tool compatibility and run `npm.cmd run lint -- PATH`; do not resave if the editor refuses a safe round trip. |
| An Android flow fails despite a valid FLO | Static verification cannot replace real Android tests, especially storage permissions and dialogs. |

## Attribution

The browser editor, codec, block schema, and React/Vite frontend are created by **[SMUsamaShah](https://github.com/SMUsamaShah)**. This repository provides Windows compatibility tooling and setup guidance; it is **not** a fork or a redistribution of the full upstream application. Upstream code is MIT licensed. Automate and its icons belong to LlamaLab.


## Fix: offline HTML opens to a blank white page

A previously generated ~633 KB `automate-web-builder.html` can contain broken JavaScript despite 103 upstream tests passing. The root cause is the pinned upstream build script `scripts/build-singlefile.mjs`: it embeds the minified JS as a replacement string, accidentally expanding literal `$&` into `</body>` and corrupting React code.

Update this Windows tooling repository and rebuild with the included repair helper:

```powershell
$repo = "$HOME\Desktop\smartorganizer-flo-builder"
git -C $repo pull --ff-only origin main
pwsh -NoProfile -ExecutionPolicy Bypass -File "$repo\scripts\Repair-AutomateWebBuilder-VisualEditor.ps1" -OpenEditor
```

If you renamed the local tools folder, set `$repo` to `$HOME\Desktop\automate-builder` instead. The helper backs up the original build tool if needed, checks the committed two-line patch through Git, applies it only if absent, rebuilds the single HTML file, checks its body delimiters, and syntax-checks its inline JavaScript using Node. It refuses partially patched source rather than generating doubled callbacks. Future runs of `Setup-AutomateWebBuilder.ps1` also apply this fix automatically. The live editor (`npm.cmd run dev`) bypasses this packaging problem.

## 10. Windows CI and repeat-install checks

The [Windows CI workflow](../.github/workflows/windows-ci.yml) exercises the setup on Node.js 24 and 26, builds the standalone HTML, runs the upstream tests, and repeats installation to catch non-idempotent repairs. Windows CI does not verify browser interactions or execution of `.flo` files on Android.
