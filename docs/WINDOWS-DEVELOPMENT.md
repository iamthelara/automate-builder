# AutomateWebBuilder - Windows Compatibility

Original project:
https://github.com/SMUsamaShah/AutomateWebBuilder

Tested upstream commit:
140979dca519196a8d04ced7dfa206d123aeb81d

## Fixes

- Fixed Windows npx subprocess ENOENT failures.
- Used the local tsx runner for test execution.
- Normalized line-ending comparisons in generated statistics tests.
- Regenerated block and statistics documentation.

## Restore Instructions

1. Clone the original AutomateWebBuilder.
2. Check out the tested upstream commit.
3. Install dependencies using npm ci.
4. Apply patches/automatewebbuilder-windows-compatibility.patch.
5. Run npm run blocks -- --write-index.
6. Run npm run docs:stats.
7. Run npm test.

## Verified Results

Test files: 15 passed
Tests passed: 103
Tests skipped: 8
Tests failed: 0

Environment: Windows / PowerShell 7
