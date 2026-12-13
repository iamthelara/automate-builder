SmartOrganizer v3.6.10 — SHA-256 output validation TEST
=====================================================

Input (must be native v3.6.9 on Desktop):
  SmartOrganizer-v3_6_9-SHA256-KEY-FIX-TEST.flo

Output (created beside input; does NOT overwrite):
  SmartOrganizer-v3_6_10-SHA256-OUTPUT-FIX-TEST.flo

How to run:
  1. Extract this ZIP into a Desktop folder.
  2. Open PowerShell in that folder.
  3. Run:
     pwsh -NoProfile -ExecutionPolicy Bypass -File ".\Run_SmartOrganizer_v3_6_10_SHA256_Output_Fix.ps1"

Why:
  The Android sha256sum command returned success (EXIT 0)
  and a 64-digit hexadecimal digest, but v3.6.9 still
  counted all those hashes as failures.

What changes:
  #300: Verify exit code 0 and that the first 64 output
        characters contain only hexadecimal digits. Does
        NOT assume exactly two spaces after the digest.
  #330: Rehash before move using the same validation,
        and require it to equal the original candidate hash.
  #477: If an attempt still fails, display output length,
        unexpected characters in the first 64 positions,
        and the next six characters after the hash.

  Existing diagnostics, duplicate exclusions and the six
  dictionary-key fixes from v3.6.9 remain in place.
  Zero added/removed blocks or connections: 477 / 657.

Important:
  This is not a final build. Android runtime behavior has
  not yet been proven. Do not move original files yet.

Test:
  1. Put three DIFFERENT files in folder A.
  2. Put exact byte-for-byte copies in folder B.
  3. Select the parent folder in menu 06, with no exclusions.
  4. Expect 3 confirmed extra copies and 0 hash failures.
  5. CANCEL at the move confirmation.
