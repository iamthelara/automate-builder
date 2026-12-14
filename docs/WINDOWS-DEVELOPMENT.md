# AutomateWebBuilder — Windows compatibility

See **[Full Windows Setup and Browser Visual Editor](WINDOWS-SETUP-VISUAL-EDITOR.md)** for tool downloads, the setup script, the live localhost editor, and the offline single-file HTML build.

Original upstream project: https://github.com/SMUsamaShah/AutomateWebBuilder

Tested upstream commit: `140979dca519196a8d04ced7dfa206d123aeb81d`

## What the patch changes

- Runs the block CLI and statistics generator through the locally installed `tsx` runner to avoid Windows `npx` subprocess `ENOENT`.
- Records `allowScripts` settings for selected `esbuild` versions (relevant for npm 12).
- Does not replace the upstream web app, native FLO library, or source data.
- A separate [offline HTML patch](../patches/automatewebbuilder-offline-html-replacement-fix.patch) uses JavaScript replacement callbacks so `$&` in bundled code is not expanded.

## Installation and maintenance

See the [complete Windows installation guide](WINDOWS-SETUP-VISUAL-EDITOR.md) for the canonical commands. The setup helper checks out the pinned upstream commit in a separate directory, applies both patches idempotently before installing npm dependencies, regenerates block/statistics docs, runs tests, and builds and syntax-checks the visual editor. For advanced manual reproduction see [BUILDING.md](../BUILDING.md).

## Previously observed test results

- Test files: 15 passed.
- Tests passed: 103.
- Skipped: 8.
- Failed: 0.

These are **historical results** from the Windows PowerShell 7 environment, not a new CI execution. The tool must be tested again after installation and it does not replace Android runtime validation of a flow.

## Regression checks

[Windows CI](../.github/workflows/windows-ci.yml) installs the pinned upstream checkout on Windows with Node.js 24 and 26, executes the upstream tests and offline build, reruns setup, and verifies the offline patch remained applied exactly once. Check the workflow run before claiming fresh Windows validation. No CI job executes Automate flows on Android.
