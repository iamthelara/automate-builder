# AutomateWebBuilder — Windows compatibility

See **[Full Windows Setup and Browser Visual Editor](WINDOWS-SETUP-VISUAL-EDITOR.md)** for tool downloads, the setup script, the live localhost editor, and the offline single-file HTML build.

Original upstream project: https://github.com/SMUsamaShah/AutomateWebBuilder

Tested upstream commit: `140979dca519196a8d04ced7dfa206d123aeb81d`

## What the patch changes

- Runs the block CLI and statistics generator through the locally installed `tsx` runner to avoid Windows `npx` subprocess `ENOENT`.
- Records `allowScripts` settings for selected `esbuild` versions.
- Does not replace the upstream web app, native FLO library, or source data.

## One-command setup

```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File ".\scripts\Setup-AutomateWebBuilder.ps1"
```

The script needs Git, Node.js/npm, and PowerShell 7. It checks out the pinned upstream commit in a separate directory, installs packages, applies the patch if necessary, regenerates block/statistics docs, tests, and builds the visual editor into `dist/automate-web-builder.html`.

## Previously observed test results

- Test files: 15 passed.
- Tests passed: 103.
- Skipped: 8.
- Failed: 0.

These are **historical results** from the Windows PowerShell 7 environment, not a new CI execution. The tool must be tested again after installation and it does not replace Android runtime validation of a flow.
