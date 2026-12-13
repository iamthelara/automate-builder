SMART FILE ORGANIZER v3.6.5 — DIRECT SAVED PRESETS (TEST ONLY)
=============================================================

WHY
The previous screenshots showed "Empty directory" in a folder picker:
that dialog was configured for directories, so JSON files were hidden.
Saved profiles should be found without opening a directory picker.

NEW BEHAVIOR
1. Select 01, 02 or 06 on the home menu.
2. Choose Try saved preset.
3. Choose the first option, "Saved presets in Settings/01", /02 or /06.
4. Automate internally lists JSON files from that mode's numbered folder.
5. Tap a preset. Its source folder is read from the JSON, checked and
   reviewed; you do NOT need to navigate to Settings or select its source.
6. "Browse elsewhere for a JSON file" is an OPTIONAL second option.
   It is a FILE picker, not a directory-only picker.
7. "Configure manually" is the third option and opens the directory picker
   for the SOURCE folder, exactly as before.

MODES
01 -> SmartOrganizer/Settings/01, profile_*.json
02 -> SmartOrganizer/Settings/02, profile_*.json
06 -> SmartOrganizer/Settings/06, dup_profile_*.json

ALL NEW PRESETS STILL SAVE INTO THESE FOLDERS.
Old files directly under Settings are untouched. Use Browse elsewhere to
select one explicitly. Data is checked before applying it.

BUILD
Input: Desktop\SmartOrganizer-v3_6_4-MODE-PRESETS-TEST.flo
Requires: Desktop\AutomateWebBuilder
Output: Desktop\SmartOrganizer-v3_6_5-DIRECT-PRESETS-TEST.flo

Extract this ZIP into any folder, type pwsh in that folder's Explorer
address bar, and run:
  pwsh -NoProfile -ExecutionPolicy Bypass -File ".\Run_SmartOrganizer_v3_6_5_Direct_Presets.ps1"

The build checks native version, block count, graph reachability and lint.

TESTING
This TypeScript passed syntax transpilation and a STRUCTURAL MOCK check:
472 blocks, 649 edges, all reachable. The structural mock does not replace
native AutomateWebBuilder validation, which runs when you execute the launcher.
The updated Android behavior has NOT been tested. Use a disposable folder and
CANCEL at the final move preview. Do not sort important files yet.
