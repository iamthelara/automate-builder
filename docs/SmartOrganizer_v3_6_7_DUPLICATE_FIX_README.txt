SmartOrganizer v3.6.7 — Duplicate detection dictionary key fix
===============================================================

This addresses the repeated #295 -> #296 -> #297 -> #298 -> #295
log pattern and the incorrect "0 confirmed extra copies" result.

BUG
Automate contains(dictionary, item) searches VALUES by default.
Our duplicate scanner was using it to check KEYS.
  - #294 could fail to increment repeated file-size counts.
  - #298 would reject files before SHA-256 comparison.
  - #303 would fail to find already seen SHA-256 digests.

FIX
Update only these three expression fields to use the "k" flag:
  contains(dupSizeCounts, "" ++ dupBytes, "k")
  contains(dupHashes, dupDigest, "k")

No file operations, sorting rules, exclusions, presets, Undo, or connections
are modified. Input is never overwritten. Reversing the 3 edits must
reproduce the original native .flo byte-for-byte or the builder refuses to save.

REQUIREMENTS
Windows PowerShell 7; existing Desktop/AutomateWebBuilder; the already
built v3.6.5 or v3.6.6 .flo on Desktop. v3.6.4 is also supported.

STEPS
1. Extract this ZIP to a new Desktop folder.
2. Open that extracted folder, then type pwsh in File Explorer's address bar.
3. Execute:
   pwsh -NoProfile -ExecutionPolicy Bypass -File ".\Run_SmartOrganizer_v3_6_7_Duplicate_Fix.ps1"

Optional: explicitly choose the input flow:
   pwsh -NoProfile -ExecutionPolicy Bypass -File ".\Run_SmartOrganizer_v3_6_7_Duplicate_Fix.ps1" -InputFlow "C:\Users\YOUR_USERNAME\Desktop\SmartOrganizer-v3_6_5-DIRECT-PRESETS-TEST.flo"

The launcher prefers v3.6.6 if it exists on Desktop, otherwise v3.6.5,
otherwise v3.6.4. Review the SOURCE line before importing.

OUTPUT
  Desktop/SmartOrganizer-v3_6_7-DUPLICATE-KEY-FIX-TEST.flo

ANDROID TEST — DO NOT MOVE IMPORTANT FILES
1. Make a disposable parent folder TestDuplicates with two child folders
   A and B. Put 3 small files in A and copy those same 3 files into B.
2. Open Automate, import the new .flo, choose 06 and select TestDuplicates
   (the common PARENT). Do not exclude A or B using a saved preset.
3. Expected result: 6 files scanned, 3 confirmed extra copies, 0 hash
   failures. If results differ, inspect the 06 review screen/log.
4. CANCEL at the final movement preview. No test files need be moved.

Limitations: SHA-256 /system/bin/sha256sum permissions and shell behavior
can vary on Android. This patch repairs a confirmed expression bug but
cannot guarantee end-to-end correctness without device testing.
