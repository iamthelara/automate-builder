# SmartOrganizer — FLO Development & Builder Scripts

Development source, historical patchers and final-release packager for the **SmartOrganizer** Android Automate flow.

## Contents

- `patches/` — versioned TypeScript patches, including the v3.6.1 baseline and v3.6.2–v3.6.11 changes.
- `launchers/` — historical PowerShell entry points. **They require the matching TypeScript file beside the launcher**, as described in [BUILDING.md](BUILDING.md).
- `development/early-experiments/` — experimental naming, scan pruning, exclusion and history scripts.
- `development/v3.7.x/` — experimental v3.7.5–v3.7.9 TypeScript patch sources and PowerShell builders. The v3.7.1–v3.7.4 milestones are documented separately while their source archives await direct publication.
- `docs/DEVELOPMENT-v3.7.1-v3.7.9.md` — detailed development history, safety notes and test status.
- `development/milestones/` — earlier v3.3/v3.4 development stages.
- `development/legacy-repairs/` — historical repair utilities.
- `development/reference-exports/` — v3.6.8 JSON graph export (not a native `.flo`).
- `release-builder/` — finalizer which validates and byte-copies a native v3.6.11 flow as v3.7.0.
- `CHANGELOG.md` — version-specific successes, regressions, and known issues.
- `BUILDER-DEPENDENCY.md` — exact external AutomateWebBuilder checkout and provenance.
- `SOURCE-MANIFEST.json` — inventories and hashes of packaged TypeScript files.

## Status

**Only v3.7.0 is the stable release**, available from the separate `smartorganizer-automate` repository. Intermediate versions and repair scripts are preserved for research. The v3.6.9 SHA-256 attempt is specifically documented as failing Android testing.

See [BUILDING.md](BUILDING.md) before running any script. Historical stages are not a tested CI build chain.

This package does **not** copy or redistribute the external AutomateWebBuilder source. See [BUILDER-DEPENDENCY.md](BUILDER-DEPENDENCY.md).

Public visibility does not automatically grant a software license. A license can be chosen by the repository owner later.


## Credits & Acknowledgements

Special thanks to **[SMUsamaShah](https://github.com/SMUsamaShah)** for developing [AutomateWebBuilder](https://github.com/SMUsamaShah/AutomateWebBuilder), the open-source project used to inspect, modify, validate, and generate native LlamaLab Automate `.flo` files.

SmartOrganizer's development workflow, TypeScript patch scripts, and native flow validation rely on AutomateWebBuilder's parsing and serialization capabilities.

SmartOrganizer is an independent project. All credit for the original AutomateWebBuilder belongs to its respective developer and contributors.

**Original project:** https://github.com/SMUsamaShah/AutomateWebBuilder

**License:** MIT — see the original repository for license terms.
