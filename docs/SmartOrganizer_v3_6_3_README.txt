SMARTORGANIZER v3.6.3 — PRESET PROMPTS (TEST BUILD)
===================================================

Purpose
-------
Immediately after selecting menu 01, 02, or 06, ask whether to try an
earlier saved preset before the source-folder picker appears.

01 / 02:
  - Try saved preset: first choose source folder, then choose a saved
    setup associated with that folder.
  - Load filename style, recursion, folder exclusions, destination and
    scope through the original native v3.6.2 preset loader.
  - A confirmation displays the loaded exclusions and settings before
    applying the setup.
  - Set up manually: skips the later saved-preset chooser entirely.

06 | Find duplicates:
  - Try saved preset: choose scan folder, then choose a matching saved
    organizing preset or previous duplicate-exclusion preset.
  - Only folder exclusions are applicable in duplicate scanning.
    The scanner still uses SHA-256, a recursive scan, and Duplicates.
  - Manual mode: optionally exclude immediate subfolders (including
    all descendants), and save these exclusions as a new scan-only
    preset in SmartOrganizer/Settings.
  - Loaded exclusion paths are checked to be descendants of the chosen
    scan folder.
  - Duplicate scan skips excluded files in both size and SHA passes.
  - The initial FileList is still recursive, so its 5,000-file safety
    limit counts excluded files as well; use a smaller scan folder if
    this limit is encountered.

IMPORTANT
---------
This is a native Automate v115 patch that targets your clean v3.6.2
output (353 blocks, 479 connections). It never overwrites the input.

Output:
  Desktop\SmartOrganizer-v3_6_3-PRESET-PROMPTS-TEST.flo

Requires:
  Desktop\AutomateWebBuilder (existing dependencies)
  Desktop\SmartOrganizer-v3_6_2-IMMEDIATE-CHECKS-TEST.flo

Instructions
------------
1. Extract ZIP to a folder on Desktop.
2. Open that folder and type pwsh into File Explorer's address bar.
3. Run:
   pwsh -NoProfile -ExecutionPolicy Bypass -File ".\Run_SmartOrganizer_v3_6_3_Preset_Prompts.ps1"
4. Check the SUCCESS message and native lint result.
5. Import the new .flo into Android Automate.
6. Start with dummy files; CANCEL at the final movement preview.

Validation
----------
The TypeScript was syntax-checked and its graph transformations exercised
against a mocked 353-block/479-edge model, resulting in a reachable
414-block/566-edge graph. The actual AutomateWebBuilder parser/linter and
Android execution are NOT available here and MUST be checked on your PC.

The existing sorting, Undo and SHA-256 copy-collection implementations
are retained but still require testing on disposable files.
