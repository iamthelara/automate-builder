SMART FILE ORGANIZER v3.6.4 — NUMBERED PRESET FOLDERS
======================================================

NEW SETTINGS LAYOUT

Internal storage / SmartOrganizer / Settings /
    01 /  -> presets for 01 Organize files
    02 /  -> presets for 02 Move & organize
    06 /  -> presets for 06 Find duplicates

01 and 02 use the existing full sorting preset format (naming,
recursion, exclusions, destination and scope). 06 saves its own
scan-only exclusion presets; it never applies sorting/destination
settings to the duplicate scanner.

After choosing 01, 02 or 06 from the HOME menu, the flow asks
whether to try a saved preset. It then asks for the source folder
and lists presets matching that source from the appropriate
numbered folder. It does not silently apply a preset; it asks
for confirmation.

If no matching preset is found in Settings/01 or Settings/02,
the flow also checks the OLD unnumbered Settings folder as a
read-only compatibility fallback. This retains access to the
profile_*.json files shown in your screenshot. Since those old
files have no 01/02 menu marker, they cannot be automatically
migrated to a numbered folder safely. Newly SAVED presets go into
the numbered folder. Nothing is moved or deleted automatically.

SETUP

Requirements:
  - Desktop/AutomateWebBuilder with its node_modules/tsx installed
  - Desktop/SmartOrganizer-v3_6_2-IMMEDIATE-CHECKS-TEST.flo
    This is the 353-block / 479-connection native flow.
    DO NOT use v3.6.3 as the input for this combined patch.

1. Extract this ZIP into a folder on Desktop.
2. Open that folder in File Explorer.
3. Click the address bar, type pwsh, press Enter.
4. Run:

   pwsh -NoProfile -ExecutionPolicy Bypass -File ".\Run_SmartOrganizer_v3_6_4_Mode_Presets.ps1"

Output:
  Desktop/SmartOrganizer-v3_6_4-MODE-PRESETS-TEST.flo

Safety and verification:
  * Input is NEVER overwritten; output is create-only.
  * The TypeScript checks model validity and lint after export.
  * The source was syntax-transpiled and its routing tested against a
    simulated 353-block/479-edge graph (418 blocks, 571 edges; all
    reachable, no duplicate ports).
  * The real AutomateWebBuilder checkout and Android UI must still be
    tested locally. Simulated tests are NOT a native-runtime guarantee.
  * Test with dummy files. CANCEL before actual file movement.
  * Existing v3.6.1, v3.6.2, v3.6.3 and JSON profiles are preserved.
