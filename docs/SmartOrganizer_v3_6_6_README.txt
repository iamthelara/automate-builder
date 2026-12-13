SMART FILE ORGANIZER v3.6.6 — MODE-LABELED UNDO AND HISTORY
==========================================================

What changes
------------
1. New journal files for 01 | Organize files save to:
       Internal storage/SmartOrganizer/History/01/
2. New journal files for 02 | Move & organize save to:
       Internal storage/SmartOrganizer/History/02/
3. New journal files for 06 | Find duplicates save to:
       Internal storage/SmartOrganizer/History/06/

4. Menu 03 | Undo previous sorting first asks which mode (01, 02, 06,
   or Legacy), then lists only journals in that folder.
5. Menu 04 | View sorting history also asks which mode.
6. Undo and history entries show their mode number before date/source.
7. Undo confirmation shows the selected mode and journal location.

What DOESN'T change
-------------------
- Existing 01/02/06 sorting/move/duplicate file-operation logic.
- History journal record format (PENDING/COMPLETED/UNDONE).
- SmartOrganizer/Settings/01, /02, /06 preset folders.
- Older history sessions directly in SmartOrganizer/History remain untouched.
  Choose 'Legacy' in 03/04 to access them; the flow will NOT migrate,
  rename or delete any old journals.
- A Legacy _dup_ filename is identified as '06 (Legacy)' in the list;
  older 01/02 files lack a reliable mode marker and are labeled unknown.

Run
---
1. Extract this ZIP into a Desktop folder.
2. Leave the v3.6.5 native .flo on the Desktop (or v3.6.4 if you haven't built 3.6.5).
3. Open PowerShell inside the extracted folder and run:

pwsh -NoProfile -ExecutionPolicy Bypass -File ".\Run_SmartOrganizer_v3_6_6_History_Mode_Folders.ps1"

4. Output will be:
Desktop\SmartOrganizer-v3_6_6-HISTORY-MODE-FOLDERS-TEST.flo

The script first chooses v3.6.5 if present, otherwise v3.6.4.
Both input and earlier flows are never overwritten.

Verification
------------
Simulated v115 builder runs, using representations of v3.6.4/v3.6.5,
passed connectivity checks:
  From v3.6.5 -> 474 blocks, 653 links, all 474 reachable.
  From v3.6.4 -> 420 blocks, 575 links, all 420 reachable.
Native validation/lint and Android testing still require your PC/device.

ANDROID SAFETY
--------------
First test menu 03 and 04 without executing restoration. Create disposable
sample folders for 01/02/06. DO NOT test actual Undo on important files.
