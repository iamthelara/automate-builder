# Development and verification

Normal desktop use needs only PowerShell 7, Node.js 24.12+ and this checkout. Node runs erasable TypeScript directly, using explicit .ts module paths and JSON import attributes. No npm install, transpiler, browser or separate repository is needed.

## Verification

- Run `node --test tools/smoke-test.ts` before installing any packages.
- To install optional developer tools, type-check and run the full preserved test suite, run `pwsh -NoProfile -ExecutionPolicy Bypass -File .\scripts\Setup.ps1 -Developer`.
- Existing patch scripts that expect the local tsx runner can use this optional developer setup. New scripts may use `node script.ts` with explicit .ts imports and erasable syntax.
- Existing npm run view/explain/blocks/lint/edit commands remain aliases for the native CLI. npm test and npm run build require the optional developer tools.
- Set FLO_FIXTURES to a directory of your private FLO samples to enable real-file regression tests. Fixtures are not uploaded or committed.

The core format data is a pinned local snapshot; schema-generation and corpus-acquisition utilities from the original research environment are not part of this repository. Historical internals documentation describes those processes, not installed commands. Do not change native format definitions without verification against representative FLOs.

Automated tests verify native processing, not interactive Windows rendering or Automate execution on Android.
