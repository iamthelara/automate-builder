# AutomateWebBuilder - Windows Development Setup

Original project:
https://github.com/SMUsamaShah/AutomateWebBuilder

Tested upstream commit:
140979dca519196a8d04ced7dfa206d123aeb81d

## Windows fixes

- Fixed Node.js subprocess npx ENOENT errors.
- Updated tests to invoke the local tsx runner.
- Addressed generated documentation and line-ending issues.
- Preserved the original AutomateWebBuilder source separately.

## Restoring the environment

1. Clone the upstream AutomateWebBuilder repository.
2. Check out the tested upstream commit.
3. Run npm ci.
4. Apply patches/automatewebbuilder-windows-fixes.patch.
5. Run npm run blocks -- --write-index.
6. Run npm run docs:stats.
7. Run npm test.

## Verified test results

Test files: 15 passed
Tests passed: 103
Tests skipped: 8
Tests failed: 0
