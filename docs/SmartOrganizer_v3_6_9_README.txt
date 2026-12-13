SMARTORGANIZER v3.6.9 -- SHA-256 & DICTIONARY KEY CORRECTION
===========================================================

Why v3.6.8 showed 20 hash failures:
  sha256sum ran successfully (EXIT 0), and returned its SHA-256 digest.
  But the Automate expression in block #300 included a raw "{64}"
  inside a quoted text literal. Automate treats this as interpolation,
  so the regex was NOT recognizing valid 64-character hex strings.

What this test patch changes:
  #300: Safe digest validation -- requires exit 0, 64 hex digits,
        and the sha256sum two-space separator before the filename.
  #330: Same validation for the PRE-MOVE hash check.
  #50, #118, #344, #346, #348, #352:
        Dictionary key checks explicitly use contains(..., ..., "k").

No new blocks or edges. The original v3.6.8 graph and diagnostic
messages remain. Expected output size is 477 blocks / 657 connections.

Build requirements:
  - Desktop\AutomateWebBuilder (your existing installed repository)
  - Desktop\SmartOrganizer-v3_6_8-SHA256-DIAGNOSTICS-TEST.flo
  - PowerShell 7, local node_modules\.bin\tsx.cmd

Steps:
  1. Extract ZIP to a Desktop folder.
  2. Open PowerShell from inside that extracted folder.
  3. Execute:
     pwsh -NoProfile -ExecutionPolicy Bypass -File ".\Run_SmartOrganizer_v3_6_9_SHA256_Key_Fix.ps1"

Expected output beside source:
  SmartOrganizer-v3_6_9-SHA256-KEY-FIX-TEST.flo

Test:
  - Use one disposable parent with 3 distinct files and 3 IDENTICAL
    copies in two child folders. Select the parent as the scan root.
  - Do not exclude either folder.
  - Expected: 3 confirmed extra copies, 0 hash failures.
  - CANCEL at MOVE DUPLICATES prompt; do not move real files yet.
  - Hash of output/Android runtime must be confirmed before final release.

This patch does not address all recovery/Undo issues identified in the
v3.6.8 static audit. It is NOT the final production flow.
