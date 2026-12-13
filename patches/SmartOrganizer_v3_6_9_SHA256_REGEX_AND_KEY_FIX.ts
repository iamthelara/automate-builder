/**
 * SmartOrganizer v3.6.9 — SHA-256 validation + dictionary key fixes.
 *
 * Input: the native, lint-clean v3.6.8 diagnostic .flo (477 blocks / 657 edges).
 * Output: SmartOrganizer-v3_6_9-SHA256-KEY-FIX-TEST.flo beside input.
 *
 * Why hashes were rejected despite exit code 0:
 *   In Automate string literals "{64}" is interpolation, so a regex
 *   quantifier like [0-9a-fA-F]{64} is NOT literal unless escaped.
 *   We use a 64-character substring, a *whole-string* hex regex with no
 *   braces, and the normal sha256sum double-space delimiter.
 *
 * Also fixes six unrelated dictionary key checks previously lacking "k".
 *
 * This script only changes the expression field in eight existing blocks.
 * It adds no blocks/edges and executes NO Android operations.
 * Input and existing output files are never overwritten.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { toModel, fromModel, validateModel, type Block } from './src/flo/model';
import { fieldKind } from './src/flo/blocks';
import { renderExpression } from './src/flo/expr';
import { parseExpression } from './src/flo/exprparse';
import { lintFlow, formatFindings } from './src/flo/lint';

const targetName = 'SmartOrganizer-v3_6_9-SHA256-KEY-FIX-TEST.flo';
function stop(message: string): never {
  throw new Error('STOP: ' + message + '\nInput native FLO remains untouched.');
}
const supplied = process.argv[2];
if (!supplied || !supplied.toLowerCase().endsWith('.flo') || !existsSync(supplied)) {
  stop('Provide the existing native v3.6.8 .flo as an argument.');
}
const input = resolve(supplied);
const output = join(dirname(input), targetName);
if (input.toLowerCase() === output.toLowerCase() || existsSync(output)) {
  stop('Refusing to overwrite an existing output: ' + output);
}
const originalBytes = Buffer.from(readFileSync(input));
const original = toModel(new Uint8Array(originalBytes));
if (original.version !== 115 ||
    original.blocks.length !== 477 ||
    original.connections.length !== 657) {
  stop(`Expected native v115 / 477 blocks / 657 edges; got v${original.version} / ` +
       `${original.blocks.length} blocks / ${original.connections.length} edges.`);
}
if (!originalBytes.equals(Buffer.from(fromModel(original)))) {
  stop('Input cannot round-trip byte-for-byte in this AutomateWebBuilder installation.');
}
function audit(label: string, m: typeof original): void {
  const invalid = validateModel(m);
  const findings = lintFlow(m);
  if (invalid.length || findings.length) {
    stop(`${label}: validation failed (${invalid.length} errors, ` +
      `${findings.length} lint findings).\n` + invalid.join('\n') +
      '\n' + formatFindings(findings));
  }
  console.log(`${label}: ${m.blocks.length} blocks, ` +
    `${m.connections.length} connections; zero lint findings.`);
}
audit('Input', original);

const model = toModel(new Uint8Array(originalBytes));
const byId = new Map<string, Block>(model.blocks.map(b => [b.id, b]));
const read = (v: unknown) => v == null ? '' : renderExpression(v as never);

type Change = {
  id: string;
  type: number;
  field: string;
  before: string;
  after: string;
};
const changes: Change[] = [
  {
    id: '50', type: 1012, field: 'value',
    before: 'contains(folderAliasMap, lowerCase(category)) ? folderAliasMap[lowerCase(category)] : destinationRoot ++ "/" ++ category',
    after:  'contains(folderAliasMap, lowerCase(category), "k") ? folderAliasMap[lowerCase(category)] : destinationRoot ++ "/" ++ category'
  },
  {
    id: '118', type: 1012, field: 'value',
    before: 'contains(collisionAliasMap, lowerCase(category)) ? collisionAliasMap[lowerCase(category)] : collisionRoot ++ "/" ++ category',
    after:  'contains(collisionAliasMap, lowerCase(category), "k") ? collisionAliasMap[lowerCase(category)] : collisionRoot ++ "/" ++ category'
  },
  {
    id: '344', type: 1058, field: 'expression',
    before: '!contains(folderAliasMap, destAliasKey) || lowerCase(split(destExistingDir, "/")[-1]) = destAliasKey',
    after:  '!contains(folderAliasMap, destAliasKey, "k") || lowerCase(split(destExistingDir, "/")[-1]) = destAliasKey'
  },
  {
    id: '346', type: 1012, field: 'value',
    before: 'contains(folderAliasMap, "duplicates") ? folderAliasMap["duplicates"] : destinationRoot ++ "/Duplicates"',
    after:  'contains(folderAliasMap, "duplicates", "k") ? folderAliasMap["duplicates"] : destinationRoot ++ "/Duplicates"'
  },
  {
    id: '348', type: 1058, field: 'expression',
    before: 'contains(folderAliasMap, "duplicates")',
    after:  'contains(folderAliasMap, "duplicates", "k")'
  },
  {
    id: '352', type: 1058, field: 'expression',
    before: '!contains(collisionAliasMap, collisionAliasKey) || lowerCase(split(existingCollisionDir, "/")[-1]) = collisionAliasKey',
    after:  '!contains(collisionAliasMap, collisionAliasKey, "k") || lowerCase(split(existingCollisionDir, "/")[-1]) = collisionAliasKey'
  },
  {
    id: '300', type: 1058, field: 'expression',
    before: 'dupHashExit = 0 && matches(substr(dupHashOut, 0, 64), "^[0-9a-fA-F]{64}$") != null',
    // Automate matches() requires a whole-string match (no ^$ needed).
    // sha256sum normally emits 64 hex characters, two spaces, then path.
    after: 'dupHashExit = 0 && #dupHashOut >= 66 && substr(dupHashOut, 64, 2) = "  " && matches(substr(dupHashOut, 0, 64), "[0-9a-fA-F]+") != null'
  },
  {
    id: '330', type: 1058, field: 'expression',
    before: 'dupMoveHashExit = 0 && lowerCase(substr(dupMoveHashOut, 0, 64)) = dupCandidateHashes[dupFileIndex]',
    // Keep the pre-move rehash check and reject malformed stdout.
    after: 'dupMoveHashExit = 0 && #dupMoveHashOut >= 66 && substr(dupMoveHashOut, 64, 2) = "  " && matches(substr(dupMoveHashOut, 0, 64), "[0-9a-fA-F]+") != null && lowerCase(substr(dupMoveHashOut, 0, 64)) = dupCandidateHashes[dupFileIndex]'
  }
];

for (const change of changes) {
  const block = byId.get(change.id);
  if (!block || block.typeId !== change.type) {
    stop(`Missing or unexpected block #${change.id}; not the expected native flow.`);
  }
  if (fieldKind(change.type, change.field) !== 'expression') {
    stop(`#${change.id}.${change.field} is not an expression field.`);
  }
  const actual = read(block.raw[change.field]);
  if (actual !== change.before) {
    stop(`Unexpected expression in #${change.id}.${change.field}:\n${actual}\n` +
      `Expected:\n${change.before}`);
  }
  block.raw[change.field] = parseExpression(change.after);
  console.log(`#${change.id}: corrected ${change.field}`);
}

function provePreservation(candidate: typeof model, stage: string): void {
  if (candidate.version !== 115 ||
      candidate.blocks.length !== original.blocks.length ||
      candidate.connections.length !== original.connections.length) {
    stop(`${stage}: unexpected graph size or flow format.`);
  }
  const restore = toModel(new Uint8Array(Buffer.from(fromModel(candidate))));
  for (const change of changes) {
    const sourceBlock = original.blocks.find(b => b.id === change.id);
    const targetBlock = restore.blocks.find(b => b.id === change.id);
    if (!sourceBlock || !targetBlock) stop(`Restore missing #${change.id}`);
    if (read(targetBlock.raw[change.field]) !== change.after) {
      stop(`${stage}: changed expression was lost at #${change.id}.`);
    }
    targetBlock.raw[change.field] = sourceBlock.raw[change.field];
  }
  if (!originalBytes.equals(Buffer.from(fromModel(restore)))) {
    stop(`${stage}: reversing the eight expression edits did not recover the ` +
         'original native .flo byte-for-byte.');
  }
}
audit('Patched', model);
provePreservation(model, 'Patched');
const outputBytes = Buffer.from(fromModel(model));
const reloaded = toModel(new Uint8Array(outputBytes));
audit('Export/reimport', reloaded);
provePreservation(reloaded, 'Export/reimport');
if (!outputBytes.equals(Buffer.from(fromModel(reloaded)))) {
  stop('Export/reimport is not byte-stable.');
}
writeFileSync(output, outputBytes, {flag: 'wx'});
console.log('\nSUCCESS: ' + output);
console.log('Changed only eight existing expressions: #50, #118, #344, #346, #348, #352, #300, #330.');
console.log('All 477 blocks and 657 connections remain intact.');
console.log('ANDROID TEST ONLY: scan a disposable folder; DO NOT approve file moves yet.');
