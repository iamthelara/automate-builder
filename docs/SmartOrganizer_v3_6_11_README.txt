SmartOrganizer v3.6.11 - PRESET AND EXCLUSION TYPE FIX (TEST)
============================================================

Problem observed in Android v3.6.10:
    Invalid duplicate preset
    This file is not a compatible 06 preset.

The official Automate type() function returns "text" for text values.
Six places mistakenly compared type(value) to "string".

Changes to ONLY 6 existing expression blocks:
    #436: 01/02 preset source path validation
    #230: 01/02 preset optional destination path validation
    #463: 06 preset source path validation
    #403: 06 loaded preset exclusion path validation
    #411: 06 size-pass file exclusion check
    #416: 06 SHA-pass file exclusion check

All change type(...) = "string"  ->  type(...) = "text".
No blocks or edges are added/removed; expected 477 blocks and 657 edges.

Build:
  1. Extract this ZIP to a Desktop folder.
  2. Open PowerShell inside that extracted folder.
  3. Run:
     pwsh -NoProfile -ExecutionPolicy Bypass -File ".\Run_SmartOrganizer_v3_6_11_Preset_Type_Fix.ps1"

Input must exist on Desktop:
  SmartOrganizer-v3_6_10-SHA256-OUTPUT-FIX-TEST.flo

Output, also on Desktop:
  SmartOrganizer-v3_6_11-PRESET-TYPE-FIX-TEST.flo

IMPORTANT AFTER 14 DUPLICATE FILES WERE MOVED:
  Keep existing v3.6.10 and session_...jsonl journal untouched.
  Do not rescan or move additional files in the same source until the
  actual files, journal and restoration have been verified.
  Back up the whole test folder and journal separately before Undo.

Verification performed off-device:
  TypeScript parse/transpile passed. Mock 477-block/657-edge model
  round-trip and six exact edits passed. The actual native .flo
  parser/linter and Android behavior remain to be tested on Windows/phone.

Release status: TEST BUILD ONLY. No claim of final safe operation.
