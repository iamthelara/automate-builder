# SmartOrganizer — Development Changelog

This is a **development history**, not a claim that every intermediate version worked. The development scripts are preserved for inspection and reproducibility. Only v3.7.0 is distributed as the stable release; its native `.flo` is byte-for-byte identical to the user-tested v3.6.11 binary.

## v3.7.0 — 13 December 2026 — Stable release

- Packaged the tested v3.6.11 flow without modifying any native blocks or links.
- SHA-256 file integrity and release artifacts documented.
- Known limitations: interruption recovery, malformed journals, same-size changed-file Undo, and full cross-device regression were not exhaustively tested.

## v3.6.11 — Preset and exclusion type correction

- Corrected six expression checks from `type(...)="string"` to Automate's `type(...)="text"`.
- Corrected loading of mode-specific presets and exclusion eligibility.
- User subsequently confirmed the flow working.

## v3.6.10 — Working SHA-256 acceptance after diagnostic iterations

- Replaced output formatting assumptions in hash validation with first-64-character hexadecimal checks.
- Preserved pre-move rehash and digest comparison.
- User showed successful movement of 14 verified extra copies, with zero skipped at move time. This does not independently prove Undo or interruption safety.

## v3.6.9 — Intermediate attempt (FAILED runtime test)

- Fixed six more dictionary key queries to `contains(dict, key, "k")`.
- Introduced a SHA-256 validation change, but Android testing still showed 27 rejected attempts, despite successful shell exit codes. **Do not ship or recommend this version.**

## v3.6.8 — Diagnostic flow

- Added bounded hash failure reporting including exit code, stderr, and stdout.
- Android diagnostics revealed `sha256sum` returned success and a digest, while the flow rejected the result.
- Exported `development/reference-exports/*.json` is a readable AutomateWebBuilder JSON graph, **not** a native `.flo`.

## v3.6.7 — Dictionary key lookup fix

- Corrected duplicate candidate dictionary lookup by explicitly requesting dictionary key search; prior default searches tested dictionary values.

## v3.6.6 — History folders by mode

- Organized journals into `History/01`, `History/02`, and `History/06`; offered mode selection and legacy journal access in Undo and View History.

## v3.6.5 — Direct preset selection

- Listed actual JSON preset files directly rather than presenting a folder-only picker; retained manual browse.

## v3.6.4 and v3.6.3 — Mode-specific preset improvements

- Added prompts after choosing mode 01, 02, or 06; mode-specific preset directories and compatibility logic.

## v3.6.2 — Immediate file-existence checks

- Updated five `FileExists` blocks to proceed immediately; multiple internal script revisions are kept as historical attempts. Some required additional fixes before successful native building.

## v3.6.1 — Nonblocking duplicate/collision detection

- Introduced nonblocking collision checks, updated category aliases and spelling, and guarded `Duplicates` and `YTDLnis` directory processing. The authentic experimental native `.flo` is in the **automate** repository's `development/experimental` folder.

## Earlier development — experimental

- Scan pruning, recursive exclusions and protected folders, session labels, history location, source-based history labels, naming and repair tooling, expanded mode 02, and collision-handling research.
- Sources are archived under `development/early-experiments`, `development/milestones`, and `development/legacy-repairs`. They are **not** separately validated releases.

### Release policy

Only publish a stable tag after native parser validation, Android tests on disposable files, and checksum verification. Do not replace a published binary with a regenerated flow under the same version number.
