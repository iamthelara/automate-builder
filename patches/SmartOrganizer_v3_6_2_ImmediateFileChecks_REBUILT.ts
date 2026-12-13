/**
 * SmartOrganizer v3.6.2 — Immediate File Checks (rebuilt from native v3.6.1).
 *
 * Purpose:
 *   Set File exists? blocks #292, #297, #306, #325 and #331 to
 *   "Proceed: Immediately" (continuity = 0).
 *
 * Safety:
 *   - Reads the original native .flo, never imports from flattened JSON.
 *   - Makes NO new blocks or graph connections.
 *   - Preserves all other block settings, menus and move/undo logic.
 *   - Rejects unexpected versions, block IDs or graph changes.
 *   - Verifies native read/write/read, validation and lint before saving.
 *   - Never overwrites input or an existing output file.
 *   - Does not run Automate or move any Android files.
 *
 * Save this .ts file into:
 *   C:\Users\YOUR_USERNAME\Desktop\AutomateWebBuilder\
 *
 * Then run from that directory:
 *   npx tsx .\SmartOrganizer_v3_6_2_ImmediateFileChecks_REBUILT.ts "C:\Users\YOUR_USERNAME\Desktop\SmartOrganizer-v3_6_1-NONBLOCKING-TEST.flo"
 *
 * Output (beside the input):
 *   SmartOrganizer-v3_6_2-IMMEDIATE-CHECKS-TEST.flo
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import { toModel, fromModel, validateModel } from './src/flo/model';
import { fieldKind } from './src/flo/blocks';
import { integerBox } from './src/flo/expr';
import { lintFlow, formatFindings } from './src/flo/lint';

const EXPECTED_VERSION = 115;
const EXPECTED_BLOCKS = 353;
const EXPECTED_CONNECTIONS = 479;
const FILE_EXISTS_TYPE = 1174;
const TARGET_IDS = ['292', '297', '306', '325', '331'] as const;
const TARGET_SET = new Set<string>(TARGET_IDS);
const OUTPUT_NAME = 'SmartOrganizer-v3_6_2-IMMEDIATE-CHECKS-TEST.flo';

function fail(message: string): never {
  throw new Error('STOP: ' + message);
}

function checkModelShape(
  model: ReturnType<typeof toModel>,
  stage: string,
): void {
  if (
    model.version !== EXPECTED_VERSION ||
    model.blocks.length !== EXPECTED_BLOCKS ||
    model.connections.length !== EXPECTED_CONNECTIONS
  ) {
    fail(
      `${stage}: expected native v${EXPECTED_VERSION}, ` +
      `${EXPECTED_BLOCKS} blocks, ${EXPECTED_CONNECTIONS} connections; ` +
      `found v${model.version}, ${model.blocks.length} blocks, ` +
      `${model.connections.length} connections.`,
    );
  }
}

function inspectLint(
  model: ReturnType<typeof toModel>,
  stage: string,
  allowWarnings: boolean,
): void {
  const invalid = validateModel(model);
  if (invalid.length !== 0) {
    fail(`${stage}: native model validation failed:\n${invalid.join('\n')}`);
  }

  const findings = lintFlow(model);
  const errors = findings.filter(f => f.severity === 'error');
  const warnings = findings.filter(f => f.severity === 'warning');

  if (errors.length || (!allowWarnings && warnings.length)) {
    fail(
      `${stage}: ${errors.length} errors and ${warnings.length} warnings.\n` +
      formatFindings(findings),
    );
  }
  console.log(
    `${stage}: ${errors.length} errors, ${warnings.length} warnings.`,
  );
}

function sameBlockMetadata(
  a: ReturnType<typeof toModel>['blocks'][number],
  b: ReturnType<typeof toModel>['blocks'][number],
): boolean {
  const lhs = a as unknown as Record<string, unknown>;
  const rhs = b as unknown as Record<string, unknown>;
  const keysA = Object.keys(lhs).filter(key => key !== 'raw').sort();
  const keysB = Object.keys(rhs).filter(key => key !== 'raw').sort();
  if (!isDeepStrictEqual(keysA, keysB)) return false;

  for (const key of keysA) {
    const left = lhs[key];
    const right = rhs[key];

    // Some native models keep object references to other blocks here.
    // Checking through those references can revisit a patched target and
    // falsely report a change. Links are checked in model.connections.
    if (left !== null && typeof left === 'object') {
      if (right === null || typeof right !== 'object') return false;
      continue;
    }
    if (!Object.is(left, right)) return false;
  }
  return true;
}

function verifyUnchanged(
  original: ReturnType<typeof toModel>,
  candidate: ReturnType<typeof toModel>,
): void {
  checkModelShape(candidate, 'Verification');

  if (!isDeepStrictEqual(original.connections, candidate.connections)) {
    fail('Connection graph changed unexpectedly.');
  }

  for (let i = 0; i < original.blocks.length; i++) {
    const a = original.blocks[i];
    const b = candidate.blocks[i];

    if (a.id !== b.id || a.typeId !== b.typeId) {
      fail(`Block order/type changed at index ${i}.`);
    }
    if (!sameBlockMetadata(a, b)) {
      fail(`Non-argument metadata changed on block #${a.id}.`);
    }

    if (!TARGET_SET.has(a.id)) {
      if (!isDeepStrictEqual(a.raw, b.raw)) {
        fail(`Settings of non-target block #${a.id} were modified.`);
      }
      continue;
    }

    // Only the target's continuity field is allowed to change.
    const { continuity: _oldMode, ...oldFields } = a.raw;
    const { continuity: _newMode, ...newFields } = b.raw;
    if (!isDeepStrictEqual(oldFields, newFields)) {
      fail(`Inputs/outputs on target #${a.id} changed unexpectedly.`);
    }
    if (!isDeepStrictEqual(b.raw.continuity, integerBox(0))) {
      fail(`Block #${a.id} is not set to Proceed: Immediately.`);
    }
  }
}

function main(): void {
  const desktop =
    process.env.USERPROFILE != null
      ? join(process.env.USERPROFILE, 'Desktop')
      : process.cwd();

  const input = resolve(
    process.argv[2] ??
    join(desktop, 'SmartOrganizer-v3_6_1-NONBLOCKING-TEST.flo'),
  );

  if (!existsSync(input) || !input.toLowerCase().endsWith('.flo')) {
    fail(`Cannot find a native .flo input: ${input}`);
  }
  if (
    basename(input).toLowerCase() === OUTPUT_NAME.toLowerCase()
  ) {
    fail('Input cannot be the output file.');
  }

  const output = join(dirname(input), OUTPUT_NAME);
  if (existsSync(output)) {
    fail(`Refusing to overwrite an existing file: ${output}`);
  }

  const bytes = Buffer.from(readFileSync(input));
  const original = toModel(new Uint8Array(bytes));
  checkModelShape(original, 'Input');

  // Guard against parser/exporter lossiness: original must be exactly
  // writable before any modification is attempted.
  const exactRoundTrip = Buffer.from(fromModel(original));
  if (!bytes.equals(exactRoundTrip)) {
    fail(
      'Input native FLO does not round-trip byte-for-byte through this ' +
      'AutomateWebBuilder checkout. No output created.',
    );
  }

  // Its known v3.6.1 warnings are allowed at input time.
  inspectLint(original, 'Input audit', true);

  // Read a fresh model so that the original remains a strict baseline.
  const edited = toModel(new Uint8Array(bytes));
  const byId = new Map(edited.blocks.map(b => [b.id, b]));

  if (fieldKind(FILE_EXISTS_TYPE, 'continuity') !== 'integer') {
    fail(
      'This AutomateWebBuilder version does not expose ' +
      'FileExists.continuity as an integer field.',
    );
  }

  for (const id of TARGET_IDS) {
    const block = byId.get(id);
    if (block == null) fail(`Missing expected File exists? block #${id}.`);
    if (block.typeId !== FILE_EXISTS_TYPE) {
      fail(
        `Block #${id} is type ${block.typeId}, ` +
        `not File exists? (${FILE_EXISTS_TYPE}).`,
      );
    }

    // 0 = Immediately; 1 = When changed.
    // The native schema stores this as a boxed integer, NOT a
    // number, string or expression AST.
    block.raw.continuity = integerBox(0);
    console.log(`#${id}: File exists? -> Proceed: Immediately`);
  }

  verifyUnchanged(original, edited);
  inspectLint(edited, 'Edited flow', false);

  const outputBytes = Buffer.from(fromModel(edited));
  const reloaded = toModel(new Uint8Array(outputBytes));
  verifyUnchanged(original, reloaded);
  inspectLint(reloaded, 'Reloaded flow', false);

  // Check idempotent re-export before writing.
  const secondExport = Buffer.from(fromModel(reloaded));
  if (!secondExport.equals(outputBytes)) {
    fail('Generated flow is not byte-stable across a second round-trip.');
  }

  writeFileSync(output, outputBytes, { flag: 'wx' });

  console.log('\nSUCCESS:', output);
  console.log(
    `Native Automate v${reloaded.version}; ` +
    `${reloaded.blocks.length} blocks, ` +
    `${reloaded.connections.length} connections.`,
  );
  console.log('Changed only the five specified File exists? Proceed modes.');
  console.log('Expected result: 0 errors, 0 warnings.');
  console.log(
    'IMPORTANT: Android runtime testing with disposable files is ' +
    'still required. Do not start by sorting valuable files.',
  );
}

main();
