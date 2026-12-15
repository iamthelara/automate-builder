# Automate Builder — Local FLO toolkit

A self-contained Windows desktop FLO editor and developer toolkit for LlamaLab Automate native `.flo` files. No external repository checkout, web editor, web server, APK extraction, browser, or cloud service is required. The codec and block schemas are included in this repository.

## Windows 10/11

Install Git, Node.js 24 or 26 (including npm), and PowerShell 7. Open PowerShell 7:

```powershell
$repo = Join-Path ([Environment]::GetFolderPath('Desktop')) 'automate-builder'
git clone https://github.com/iamthelara/automate-builder.git $repo
pwsh -NoProfile -ExecutionPolicy Bypass -File "$repo\scripts\Setup.ps1" -OpenViewer
```

For an existing clean checkout, update and rebuild:

```powershell
git -C $repo pull --ff-only origin main
pwsh -NoProfile -ExecutionPolicy Bypass -File "$repo\scripts\Setup.ps1" -OpenViewer
```

Open the viewer without reinstalling:

```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File "$repo\scripts\Open-FloViewer.ps1"
```

Pass `-Flow "C:\path\example.flo"` to open a file directly. The desktop viewer offers a searchable block list, original coordinates and connections, full-flow fit, cursor-centred mouse-wheel zoom, drag-to-pan, coloured Automate-style IN/GO/OK/YES/NO/FAIL/DO ports, click-to-inspect and block-list navigation, argument inspection and optional JSON export. The canvas uses rounded cards, circular coloured ports, dotted grid, light/dark themes and rounded orthogonal connection lanes. Routes are reconstructed from native connectivity; they are not the private Android routing implementation. For matching block glyphs, optionally place your own locally obtained compatible AutomateIcons.ttf in assets/ (not distributed or committed). Otherwise built-in symbols are used. At overview scale, labels are hidden to keep large flows readable. Titles, argument previews, IDs and issue dots have separate clipped regions; port circles do not overlap the caption. Selection uses a theme-specific fill and outline. The top toolbar provides New FLO, Open FLO, Save, Save As, Import JSON and Export JSON, followed by search and canvas controls. The File menu and keyboard shortcuts remain available. Hand / Pan toggles a navigation-only canvas with hand cursor; middle-mouse dragging also pans. The Problems panel automatically refreshes on open/edit/undo, shows error and warning counts, highlights affected blocks and jumps to a block on a single click (or Enter on a selected problem). Debug log captures editor-operation errors and decoder output, with optional copy/export. Diagnostics are static, not Android execution logs. Open an existing FLO or create a new one from File > New. Import readable JSON using File > Import JSON, or export/import a lossless native backup JSON. Double-click a block to edit typed fields; use Edit > Add block (Ctrl+B), Delete, Connect or Disconnect. Click an output port then a target block to connect, or Shift-drag a block to move it on the grid. Undo/redo use native file snapshots. File > Save As writes a new native FLO; replacing an existing file also creates a timestamped .bak copy. Unchanged native fields are preserved. Readable JSON may omit native-only data, and unsupported arguments are rejected instead of converted to strings. Static validation does not establish Android runtime correctness. Exported reports may contain private data. Initial dependency installation needs npm registry access; viewing is offline.

## Developer tools

Run from the repository root:

```powershell
npm.cmd run build
npm.cmd test
npm.cmd run view -- "C:\path\flow.flo"
npm.cmd run explain -- "C:\path\flow.flo"
npm.cmd run lint -- "C:\path\flow.flo"
npm.cmd run blocks -- --all
```

Use `src/flo/model.ts`, `codec.ts`, `expr.ts`, `exprparse.ts`, `blocks.ts` and `lint.ts` directly for native flow generation/patching. Keep project scripts at the root if they import `./src/flo/...`. Readable JSON is an inspection projection, not a lossless backup; use the separate native backup JSON option for byte-exact backup. The codec retains the pinned native format and existing native API. Use disposable test files; static validation is not Android execution testing.

SmartOrganizer flows and their sources are maintained separately in [smartorganizer-automate](https://github.com/iamthelara/smartorganizer-automate).

## Credits and license

See [CREDITS.md](CREDITS.md) and [third-party MIT license](LICENSES/third-party-MIT.txt). Unofficial, not affiliated with LlamaLab.
