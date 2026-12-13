# Building and reproducing the release

## Requirements

- Windows PowerShell 7 (`pwsh`), Node.js and npm.
- Separate local checkout of [AutomateWebBuilder](https://github.com/SMUsamaShah/AutomateWebBuilder), matching recorded commit `140979dca519196a8d04ced7dfa206d123aeb81d`.
- Install that project's dependencies in its own directory, e.g. `npm install`; `node_modules\.bin\tsx.cmd` must exist.
- **Native** Automate `.flo` input from the appropriate prior version. JSON exported graphs are not interchangeable with native FLO files.

## Use an archived version patch

The historical PowerShell launchers were originally distributed with their corresponding TypeScript patch file **in the same folder**. This GitHub repository keeps them in separate `launchers/` and `patches/` directories for browsing. Before running a historical launcher:

1. Create a working directory outside your repositories.
2. Copy the matching `launchers/Run_SmartOrganizer_....ps1` and matching `patches/SmartOrganizer_....ts` into that same directory.
3. Run the launcher with its required `-InputFlow` argument, and inspect the log.

Some historical builds intentionally failed and were superseded. They are source history, **not** a fully tested start-to-finish build pipeline. Do not run them in order expecting every version to work.

## Repackage the tested final `.flo` without changing it

The stable v3.7.0 `.flo` is already in the other repository and does not need rebuilding. To audit a locally held native v3.6.11 flow and build a byte-identical v3.7.0 release:

```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File .\release-builder\Run_SmartOrganizer_v3_7_0_FINAL.ps1 -InputFlow 'C:\path\SmartOrganizer-v3_6_11-PRESET-TYPE-FIX-TEST.flo'
```

Do not put this release-builder command in a directory already containing its output filenames, because it deliberately refuses to overwrite them. A real compatible AutomateWebBuilder installation is required; passing a synthetic/mock JSON model is not a native verification.

## Authentication and licensing

Never commit API tokens, private user data, developer credentials, `.env` files, `node_modules`, or personally identifying example paths. No software license is applied by this archival package; the repository owner should choose one deliberately if public reuse is desired.
