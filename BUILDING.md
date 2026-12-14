# Windows restore and validation

Tooling origin: [SMUsamaShah/AutomateWebBuilder](https://github.com/SMUsamaShah/AutomateWebBuilder)

1. Obtain the original upstream AutomateWebBuilder code.
2. Check out the tested upstream commit `140979dca519196a8d04ced7dfa206d123aeb81d`.
3. Run `npm ci` from the upstream checkout.
4. Apply `patches/automatewebbuilder-windows-compatibility.patch` (from this repository) in that checkout.
5. Run `npm run blocks -- --write-index`, then `npm run docs:stats` and `npm test`.

The original reported Windows result was **103 passed, 8 skipped, 0 failed**. This is a historical record, not a re-run made by GitHub at this change.

The SmartOrganizer-specific FLO patch scripts and release files have been moved to [smartorganizer-automate/source-archive](https://github.com/iamthelara/smartorganizer-automate/tree/main/source-archive).
