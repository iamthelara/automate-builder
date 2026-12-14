# SmartOrganizer development updates — v3.7.1–v3.7.9

> **Status: development / test only.** v3.7.0 is the stable release. Historical scripts are retained for troubleshooting and inspection, not as a guaranteed reproducible end-to-end pipeline. Do not publish any newer `.flo` as stable until Android testing passes.

| Version | Development change | Notes |
| --- | --- | --- |
| v3.7.1 | Removed unused Tools & Safety menu | Menu cleanup; experimental alternate external-storage patch not included. |
| v3.7.2 | Renumbered Find Duplicates to 05; descriptive Settings/History folders | Old preset and Undo directories may require migration. |
| v3.7.3 | Raised duplicate-scan cap from 5,000 to 20,000 files | Interim cap increase, not streaming. |
| v3.7.4 | Raised default file cap for 01, 02 and 05 to 50,000 | Scanner still uses in-memory file lists. |
| v3.7.5 | Manual limit editor appears only when limits overflow | Folder-queue protection remains separate. |
| v3.7.6 | Live Android notification progress for scanning, planning, hashing and moving | Exact percentage only when total is known. |
| v3.7.7 | Full-root warning and protected exclusion selection for 05 | Must test directory pruning and SHA-256 on Android. |
| v3.7.8 | Extended full-root caution to modes 01/02 | **Superseded initial patch** failed route assertions; fixed source/launcher retained. |
| v3.7.9 | Moved 01/02 warning immediately after root source selection | Still requires native compilation and Android safety tests. |

## Files

- `development/v3.7.x/*.ts`: published development patch sources for v3.7.5–v3.7.9.
- `development/v3.7.x/*.ps1`: matching self-contained PowerShell launchers, including the superseded and corrected v3.7.8 variants.
- v3.7.1–v3.7.4 are documented milestones; their older source archives are **not yet committed to GitHub**. They are retained in the prepared local upload package.
- Some historical launchers embed the corresponding TypeScript and others expect a specific file beside the launcher. Read the script comments before running.
- Build inputs are native `.flo` files of the expected version; the builder repository does **not** redistribute the original AutomateWebBuilder source.
- `smartorganizer-automate` remains unchanged at stable v3.7.0.

## Credits

Original native FLO toolchain: [SMUsamaShah/AutomateWebBuilder](https://github.com/SMUsamaShah/AutomateWebBuilder). SmartOrganizer is an independent project.
