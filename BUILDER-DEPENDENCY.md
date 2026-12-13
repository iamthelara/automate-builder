# AutomateWebBuilder — External Tooling Dependency

SmartOrganizer TypeScript development scripts depend on the third-party AutomateWebBuilder project:

- Source: https://github.com/SMUsamaShah/AutomateWebBuilder
- Recorded upstream commit from the user's development checkout: `140979dca519196a8d04ced7dfa206d123aeb81d`
- Recorded local package version: `0.1.0`
- Tools used: `node_modules/.bin/tsx.cmd`, `src/flo/model`, `expr`, `exprparse`, `blocks`, and `lint`.

The upstream AutomateWebBuilder source is **not included** in this repository. Its licensing and supported versions must be checked independently before redistribution or modification.

Do not run historical scripts against a different native parser version without reviewing `validateModel`, `toModel`, `fromModel`, and compatibility with native Automate `.flo` format v115.

There were no tracked changes to the user's AutomateWebBuilder checkout in the supplied Git status. Only untracked project scripts were staged here.
