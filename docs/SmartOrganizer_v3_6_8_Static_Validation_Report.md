# SmartOrganizer v3.6.8 — Static Validation Report

**Source:** `SmartOrganizer-v3_6_8-SHA256-DIAGNOSTICS-TEST.json` (uploaded December 13, 2026).
**Scope:** Static inspection of the AutomateWebBuilder JSON export, not Android execution or a native `.flo` parser/linter run.

## Overall verdict

**Not final-release ready.** The JSON flow's connectivity is intact, but defects remain in dictionary lookups and there are recovery hazards requiring correction and testing.

## Mechanical checks (performed and passed)

| Check | Result |
|---|---|
| Export format | `automate-web-builder/flow@1` |
| Native format reported by export | `115` |
| Unique blocks | `477 / 477` |
| Directed edges | `657` |
| Invalid edge targets | `0` |
| Blocks reachable from Flow beginning (#1) | `477 / 477` |
| Blocks without incoming connection (excluding start) | `0` |
| Blocks without outgoing connection | `0` |
| Dictionary key checks in duplicate scanner (#294, #298, #303) | Explicit `"k"` flag, as required |
| First-three-hash-failures diagnostic (#476-#477) | Connected and counter-bounded |
| Hash exit code/stdout/stderr variables | Assigned at #299, checked at #300, reported by #477 |
| Hash checked again before a duplicate move | Yes, #329 → #330 |

## Confirmed defect: six more dictionary key tests lack `"k"`

Automate's `contains(dictionary, value)` searches dictionary **values** by default. A key search requires `"k"`. The following blocks fail to request key search:

- #50: `contains(folderAliasMap, lowerCase(category))`
- #118: `contains(collisionAliasMap, lowerCase(category))`
- #344: `!contains(folderAliasMap, destAliasKey)`
- #346: `contains(folderAliasMap, "duplicates")`
- #348: `contains(folderAliasMap, "duplicates")`
- #352: `!contains(collisionAliasMap, collisionAliasKey)`

These can break case-insensitive reuse of existing category/collision folders and duplicate folder resolution. Each needs an appropriate third argument `"k"`.

Source: https://llamalab.com/automate/doc/function/contains.html

## SHA-256 test: diagnostic logic exists; the cause of Android failures is still unknown

- #299 executes `/system/bin/sha256sum` with `cliEncode(dupCurrent)` for candidate files.
- #300 accepts only exit code zero with a 64-character hexadecimal prefix.
- On failure, #476 records at most the first three diagnostic samples via #477, then increments `dupHashFailures` at #301.
- #317 shows failure count and captured diagnostics; #316 shows them in the move preview.
- #329-#330 rehash source content before a confirmed duplicate is moved.

The reported `20` failed hash attempts in the previous v3.6.7 screenshot are runtime evidence of failed acceptance; the JSON file alone does not identify whether the cause is permissions, a non-shell-readable path, an unavailable command, or formatting of stdout.

Automate Shell command documentation confirms `cliEncode` is suitable for arguments and that stdout, stderr and exit code are available.

Source: https://llamalab.com/automate/doc/block/shell_command.html

## Recovery and safety findings requiring final-build review

1. **Undo journal parser has no per-line error recovery.** #89-#91 iterate JSONL and call `jsonDecode(undoLine)` directly. A truncated line from an interrupted write may terminate Undo, rather than skipping/reporting the bad line.
2. **Undo verifies only file size**, #100-#101. Modified content with the same byte count could be moved back as though unchanged. Content-hash verification or clear risk handling is recommended for a safety-conscious final build.
3. **Duplicate move journal path has no explicit failure handler around #334.** #333 writes PENDING, #334 moves, and #335 writes COMPLETED. A move failure/interruption may leave a PENDING record. No safe reconciliation for the resulting ambiguous operation is demonstrated in this export.
4. **SHA failures do not block the final move approval.** #316 still offers MOVE DUPLICATES after some hash failures, as long as candidates were verified. Consider requiring zero hash failures (or clearly warning about partial verification).
5. **The 5,000-file cap is evaluated after a recursive FileList.** #286 lists recursively before #288 checks the list length, so the list operation itself can still be expensive.
6. **Flow integrity is not equal to run-time file safety.** No Android filesystem, permission or copy/move tests were run in this static audit.

## What passed, but still needs Android verification

- Home menu options 01–06 exist and have connected branches.
- Preset paths include `SmartOrganizer/Settings/01`, `/02`, `/06`.
- History paths include `SmartOrganizer/History/01`, `/02`, `/06`, with an older-sessions fallback in the root History folder.
- 06 uses same-size prefilter, SHA-256 confirmation, a separate `Duplicates` destination, a move preview, and rehashes candidates before move.
- Undo has a confirmation, refuses to overwrite an existing original path (#102), and appends UNDONE records after a successful returned move path.

## Final-release gate (after user test)

1. Read first three diagnostic errors produced by v3.6.8 on Android; determine SHA-256 failure cause.
2. Correct the cause and demonstrate exact duplicate detection: 6 files = 3 originals + 3 identical copies, no hash failures; verify that different files with equal size are not flagged.
3. Patch all six remaining dictionary key lookups, then rebuild and pass native linter and Android tests.
4. Verify 01 and 02 with the original preset, a new preset, exclusions, destination collision, and cancel-before-move.
5. Test moves and Undo using disposable files, then compare file hashes before/after; test interrupted and malformed journals safely.
6. Save and separately verify the final native `.flo`, including block count, edges, and Android import.

**Not yet verified:** file-permission behavior, SHA-256 execution result, user-confirmed move/Undo correctness, corruption recovery, native `.flo` round-trip for this specific JSON export, and runtime performance.
