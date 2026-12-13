/**
 * SmartOrganizer v3.6.11 — PRESET TEXT-TYPE & EXCLUSION FIX (test build)
 *
 * Input: SmartOrganizer-v3_6_10-SHA256-OUTPUT-FIX-TEST.flo
 * Output: SmartOrganizer-v3_6_11-PRESET-TYPE-FIX-TEST.flo
 *
 * Root cause:
 * Automate's type(textValue) returns "text", NOT "string".
 * The six blocks below erroneously used "string", rejecting JSON presets
 * and preventing duplicate-scan exclusions from being recognized.
 *
 * Only six expression fields change. No graph or block modifications.
 * Existing v3.6.10 SHA-256 validation and all previous settings remain.
 * This script never runs on or modifies Android user files.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { toModel, fromModel, validateModel, type Block } from './src/flo/model';
import { fieldKind } from './src/flo/blocks';
import { parseExpression } from './src/flo/exprparse';
import { renderExpression } from './src/flo/expr';
import { lintFlow, formatFindings } from './src/flo/lint';

const OUT_NAME = 'SmartOrganizer-v3_6_11-PRESET-TYPE-FIX-TEST.flo';
function fail(reason: string): never {
  throw new Error('STOP: ' + reason + '\nOriginal input FLO remains untouched.');
}
const arg = process.argv[2];
if (!arg || !arg.toLowerCase().endsWith('.flo') || !existsSync(arg)) {
  fail('Pass the existing v3.6.10 native .flo as the first argument.');
}
const input = resolve(arg);
const output = join(dirname(input), OUT_NAME);
if (input.toLowerCase() === output.toLowerCase() || existsSync(output)) {
  fail('Refusing to overwrite existing output: ' + output);
}
const originalBytes = Buffer.from(readFileSync(input));
const original = toModel(new Uint8Array(originalBytes));
if (original.version !== 115 ||
    original.blocks.length !== 477 ||
    original.connections.length !== 657) {
  fail(`Expected v115, 477 blocks, 657 connections; found v${original.version}, ` +
    `${original.blocks.length} blocks, ${original.connections.length} connections.`);
}
if (!originalBytes.equals(Buffer.from(fromModel(original)))) {
  fail('Input cannot round-trip byte-for-byte with this AutomateWebBuilder installation.');
}
function verifyLint(m: typeof original, phase: string): void {
  if (m.version !== 115 ||
      m.blocks.length !== original.blocks.length ||
      m.connections.length !== original.connections.length) {
    fail(phase + ': changed flow structure.');
  }
  const problems = validateModel(m);
  const lint = lintFlow(m);
  if (problems.length || lint.length) {
    fail(`${phase}: validation ${problems.length}, lint ${lint.length}.\n` +
      problems.join('\n') + '\n' + formatFindings(lint));
  }
  console.log(`${phase}: ${m.blocks.length} blocks; ${m.connections.length} edges; 0 lint findings.`);
}
verifyLint(original, 'Input');
const model = toModel(new Uint8Array(originalBytes));
const byID = new Map(model.blocks.map(b => [b.id, b]));
const readable = (v: unknown) => v == null ? '' : renderExpression(v as never);

interface Fix {
  id: string;
  typeId: number;
  field: 'expression';
  oldToken: string;
  newToken: string;
}
const fixes: Fix[] = [
  {
    id:'436', typeId:1058, field:'expression',
    oldToken:'type(profileData[1]) = "string"',
    newToken:'type(profileData[1]) = "text"'
  },
  {
    id:'230', typeId:1058, field:'expression',
    oldToken:'type(profileData[6]) = "string"',
    newToken:'type(profileData[6]) = "text"'
  },
  {
    id:'463', typeId:1058, field:'expression',
    oldToken:'type(dupPresetData[1]) = "string"',
    newToken:'type(dupPresetData[1]) = "text"'
  },
  {
    id:'403', typeId:1058, field:'expression',
    oldToken:'type(dupExclusionPath) = "string"',
    newToken:'type(dupExclusionPath) = "text"'
  },
  {
    id:'411', typeId:1058, field:'expression',
    oldToken:'type(dupExcludeFolder) = "string"',
    newToken:'type(dupExcludeFolder) = "text"'
  },
  {
    id:'416', typeId:1058, field:'expression',
    oldToken:'type(dupExcludeFolder) = "string"',
    newToken:'type(dupExcludeFolder) = "text"'
  }
];

const expectedValues = new Map<string, string>();
for (const fix of fixes) {
  const b: Block | undefined = byID.get(fix.id);
  if (!b || b.typeId !== fix.typeId) {
    fail(`Incorrect or absent block #${fix.id}.`);
  }
  if (fieldKind(b.typeId, fix.field) !== 'expression') {
    fail(`#${fix.id}.${fix.field} is not an Automate expression field.`);
  }
  const oldExpr = readable(b.raw[fix.field]);
  const fragments = oldExpr.split(fix.oldToken);
  if (fragments.length !== 2 || oldExpr.includes(fix.newToken)) {
    fail(`#${fix.id}: unexpected text-type expression; refusing a blind edit.\n${oldExpr}`);
  }
  const newExpr = fragments.join(fix.newToken);
  b.raw[fix.field] = parseExpression(newExpr);
  expectedValues.set(fix.id, newExpr);
  console.log(`#${fix.id}: ${fix.oldToken} -> ${fix.newToken}`);
}

function preservationProof(candidate: typeof original, stage: string): void {
  verifyLint(candidate, stage);
  // Reparse the patched native bytes, reverse ONLY the authorized
  // six expression changes, and prove the original bytes are reproduced.
  const restore = toModel(new Uint8Array(Buffer.from(fromModel(candidate))));
  for (const fix of fixes) {
    const b = restore.blocks.find(x => x.id === fix.id);
    const prev = original.blocks.find(x => x.id === fix.id);
    if (!b || !prev || readable(b.raw[fix.field]) !== expectedValues.get(fix.id)) {
      fail(`${stage}: patch did not survive native encoding at #${fix.id}.`);
    }
    b.raw[fix.field] = prev.raw[fix.field];
  }
  const reconstructed = Buffer.from(fromModel(restore));
  if (!reconstructed.equals(originalBytes)) {
    fail(`${stage}: reverse-edit preservation proof failed.`);
  }
}

preservationProof(model, 'Patched');
const outputBytes = Buffer.from(fromModel(model));
const reloaded = toModel(new Uint8Array(outputBytes));
preservationProof(reloaded, 'Export/reimport');
if (!outputBytes.equals(Buffer.from(fromModel(reloaded)))) {
  fail('Output is not stable over a second native export.');
}
writeFileSync(output, outputBytes, {flag:'wx'});
console.log('\nSUCCESS: ' + output);
console.log('All six text-type checks fixed, with 477 blocks and 657 edges unchanged.');
console.log('WARNING: Only test on disposable files; do not run duplicate collection on valuable data.');
