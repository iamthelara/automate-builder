SMARTORGANIZER v3.6.8 — SHA256 DIAGNOSTICS (PRESERVATION FIX v2)
===================================================================

WHY THE PREVIOUS BUILD FAILED
-----------------------------
The SHA256 diagnostics builder added 3 blocks and 4 connections, then
attempted to reverse the changes as a strict byte-for-byte proof.
However, AutomateWebBuilder.createBlock() also increments the native
nextId allocator and appends block IDs to the native top-level order.
The old proof did not restore those two metadata fields before serializing.
That makes the "Preservation proof failed" message a false alarm even
when the original 3 diagnostic nodes were the only changes.

THIS PACKAGE
------------
The builder now restores the original nextId AND order when it verifies
that reverting the diagnostic additions produces the original input bytes.
All existing SHA-256 commands, duplicate match logic and Android file
move commands remain untouched.

INSTALL/RUN
-----------
1. Extract this ZIP into the same Desktop folder as the earlier v3.6.8 ZIP,
   REPLACING previous versions of the 3 files.
2. Keep your v3.6.7 .flo on your Desktop. You do NOT need to change it.
3. Open PowerShell in the extracted folder and run:

pwsh -NoProfile -ExecutionPolicy Bypass -File ".\Run_SmartOrganizer_v3_6_8_SHA256_Diagnostics.ps1"

OUTPUT
------
Desktop\SmartOrganizer-v3_6_8-SHA256-DIAGNOSTICS-TEST.flo

It will refuse to overwrite an existing v3.6.8 output; no old files
will be replaced. See Desktop\SmartOrganizer-v3_6_8-build-log.txt for errors.

ANDROID TEST
------------
Import the new .flo and scan only a disposable duplicate test folder.
Take a screenshot of the "FIRST HASH ERRORS" diagnostics. Do not approve
any actual duplicate moves until the hashing failure has been diagnosed.

VERIFICATION STATUS
-------------------
TypeScript transpilation passed in this environment. The actual native
AutomateWebBuilder build and Android runtime cannot be performed here.
The strict byte-preservation proof remains enabled.
