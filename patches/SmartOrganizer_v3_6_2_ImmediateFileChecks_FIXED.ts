/**
 * SmartOrganizer v3.6.2 – Immediate File Checks, FIX v2.
 *
 * Read native v3.6.1 (v115) without flattening the Automate graph.
 * Set only File exists? blocks 292, 297, 306, 325, 331 to
 * Proceed: Immediately (continuity = integerBox(0)).
 *
 * IMPORTANT: Automate blocks contain circular references through their
 * outgoing ports (onPositive, onComplete, etc.). Do not JSON.stringify or
 * deep-compare entire block objects. Such comparisons follow connections
 * into modified target blocks and report false positives on block #1.
 *
 * Instead, this script proves that all other serialized content is unchanged
 * by (1) exporting the modified native flow, (2) parsing that export,
 * (3) undoing exactly the five continuity edits in memory, and
 * (4) requiring the resulting bytes to equal the original native file.
 * No output is written unless all checks succeed.
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { toModel, fromModel, validateModel } from './src/flo/model';
import { fieldKind } from './src/flo/blocks';
import { integerBox, renderExpression } from './src/flo/expr';
import { lintFlow, formatFindings } from './src/flo/lint';

const INPUT_NAME = 'SmartOrganizer-v3_6_1-NONBLOCKING-TEST.flo';
const OUTPUT_NAME = 'SmartOrganizer-v3_6_2-IMMEDIATE-CHECKS-TEST.flo';
const TARGETS: ReadonlyArray<readonly [string, string]> = [
  ['292', 'dupCurrent'],
  ['297', 'dupCurrent'],
  ['306', 'dupPlannedTarget'],
  ['325', 'dupMoveSource'],
  ['331', 'dupMoveTarget'],
];

function stop(message: string): never {
  throw new Error('STOP: ' + message + '\nThe source .flo has not been altered.');
}

type FlowModel = ReturnType<typeof toModel>;

function assertShape(flow: FlowModel, stage: string): void {
  if (flow.version !== 115 || flow.blocks.length !== 353 || flow.connections.length !== 479) {
    stop(`${stage}: expected native Automate v115 with 353 blocks / 479 edges, ` +
      `got v${flow.version} with ${flow.blocks.length} blocks / ${flow.connections.length} edges.`);
  }
}

function audit(flow: FlowModel, stage: string, allowKnownWarnings: boolean): void {
  const validation = validateModel(flow);
  if (validation.length) stop(`${stage} failed native model validation:\n${validation.join('\n')}`);

  const findings = lintFlow(flow);
  const errors = findings.filter(f => f.severity === 'error');
  const warnings = findings.filter(f => f.severity === 'warning');
  console.log(`${stage}: ${errors.length} errors, ${warnings.length} warnings.`);

  if (errors.length) stop(`${stage} has lint errors:\n${formatFindings(findings)}`);
  if (allowKnownWarnings) {
    // The v3.6.1 file has exactly five missing-FileExists.continuity warnings.
    // The script will fix only the verified five target blocks, then demand zero warnings.
    if (warnings.length !== 5) {
      stop(`${stage}: expected five missing-continuity warnings, found ${warnings.length}.\n` +
        formatFindings(findings));
    }
  } else if (warnings.length || findings.length) {
    stop(`${stage} is not completely clean:\n${formatFindings(findings)}`);
  }
}

function targets(flow: FlowModel) {
  const byId = new Map(flow.blocks.map(b => [b.id, b]));
  return TARGETS.map(([id, expectedPath]) => {
    const block = byId.get(id);
    if (!block) stop(`Missing target block #${id}`);
    if (block.typeId !== 1174) stop(`Block #${id} is not a File exists? block.`);
    if (block.raw.path == null || renderExpression(block.raw.path as never) !== expectedPath) {
      stop(`Wrong file path for #${id}; expected ${expectedPath}.`);
    }
    return { id, expectedPath, block };
  });
}

function main(): void {
  const home = process.env.USERPROFILE ?? process.env.HOME ?? process.cwd();
  const input = resolve(process.argv[2] ?? join(home, 'Desktop', INPUT_NAME));
  if (!input.toLowerCase().endsWith('.flo') || !existsSync(input)) {
    stop(`Native v3.6.1 input .flo not found: ${input}`);
  }
  if (basename(input).toLowerCase() === OUTPUT_NAME.toLowerCase()) {
    stop('Input must not be the output name.');
  }
  const output = join(dirname(input), OUTPUT_NAME);
  if (existsSync(output)) stop(`Refusing to overwrite existing output: ${output}`);

  if (fieldKind(1174, 'continuity') !== 'integer') {
    stop('Installed AutomateWebBuilder has an unexpected FileExists.continuity schema.');
  }

  // Read native bytes and demonstrate that the existing repository can
  // serialize the unmodified input byte-for-byte before applying any patch.
  const originalBytes = Buffer.from(readFileSync(input));
  const model = toModel(new Uint8Array(originalBytes));
  assertShape(model, 'Input');
  if (!Buffer.from(fromModel(model)).equals(originalBytes)) {
    stop('Input is not byte-exact round-trippable with this AutomateWebBuilder version.');
  }
  audit(model, 'Input audit', true);

  const entries = targets(model);
  for (const { id, expectedPath, block } of entries) {
    if (block.raw.continuity != null) {
      stop(`Block #${id} already has a Proceed mode; expected unset.`);
    }
    block.raw.continuity = integerBox(0);
    console.log(`#${id}: File exists? (${expectedPath}) -> Proceed: Immediately`);
  }

  assertShape(model, 'Edited flow');
  audit(model, 'Edited flow', false);

  const changedBytes = Buffer.from(fromModel(model));
  if (changedBytes.equals(originalBytes)) {
    stop('Export is identical to input; changes did not serialize.');
  }
  const reloaded = toModel(new Uint8Array(changedBytes));
  assertShape(reloaded, 'Reloaded output');
  audit(reloaded, 'Reloaded output', false);

  const reloadedEntries = targets(reloaded);
  for (const { id, block } of reloadedEntries) {
    if (block.raw.continuity == null) {
      stop(`Block #${id} lost its Proceed mode on native reimport.`);
    }
  }

  // Prove that the five reloaded values are exactly the expected integerBox(0).
  // Setting all five again must produce the IDENTICAL native bytes.
  // This checks persistence without deep-comparing linked block graphs.
  const unchangedReexport = Buffer.from(fromModel(reloaded));
  if (!unchangedReexport.equals(changedBytes)) {
    stop('Generated native file is not byte-stable after read/write.');
  }
  for (const { block } of reloadedEntries) {
    block.raw.continuity = integerBox(0);
  }
  if (!Buffer.from(fromModel(reloaded)).equals(changedBytes)) {
    stop('Reloaded File exists? Proceed modes differ from integerBox(0).');
  }

  // Definitive preservation check: remove ONLY the five newly added
  // continuity fields from the RELOADED output, then serialize the rest.
  // If ANY other serializable setting, connection, block ID, or position
  // was changed, the binary will not match the original.
  for (const { block } of reloadedEntries) {
    delete block.raw.continuity;
  }
  const restoredBytes = Buffer.from(fromModel(reloaded));
  if (!restoredBytes.equals(originalBytes)) {
    stop('Reversing the five changes did not exactly reproduce the original .flo. ' +
      'No output created; review your AutomateWebBuilder version.');
  }
  console.log('Preservation check: PASS (original binary restored byte-for-byte).');

  writeFileSync(output, changedBytes, { flag: 'wx' });
  console.log(`\nSUCCESS: ${output}`);
  console.log('Native v115; 353 blocks, 479 edges. Exactly five FileExists modes updated.');
  console.log('0 lint errors, 0 warnings. Source v3.6.1 unchanged.');
  console.log('TEST WITH DISPOSABLE FILES ONLY; cancel at the final move preview.');
}

main();
