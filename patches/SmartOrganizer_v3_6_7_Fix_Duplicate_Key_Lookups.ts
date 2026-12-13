/**
 * SmartOrganizer v3.6.7 — duplicate dictionary key lookup repair.
 *
 * SOURCE: v3.6.4, v3.6.5 or v3.6.6 native Automate v115 .flo.
 * OUTPUT: SmartOrganizer-v3_6_7-DUPLICATE-KEY-FIX-TEST.flo (new file).
 *
 * Root cause:
 * Automate contains(dictionary, value) checks dictionary VALUES by default.
 * The duplicate scanner mistakenly passes dictionary KEYS, so its size
 * counter never increases beyond 1 and its SHA-256 match check always fails.
 * To check keys, use contains(dictionary, key, "k").
 * See https://llamalab.com/automate/doc/function/contains.html
 *
 * Native edits: only these 3 existing expression fields:
 * #294 Dictionary put.value: dupSizeCounts key lookup
 * #298 Expression true?.expression: same-size candidate check
 * #303 Expression true?.expression: SHA-256 digest key lookup
 *
 * No blocks or connectors are added or removed, no Android files are moved
 * by this TypeScript program. The baseline .flo is never overwritten.
 * This patch requires native build/lint plus Android testing on DUMMY FILES.
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { toModel, fromModel, validateModel, type Block } from './src/flo/model';
import { parseExpression } from './src/flo/exprparse';
import { renderExpression } from './src/flo/expr';
import { fieldKind } from './src/flo/blocks';
import { lintFlow, formatFindings } from './src/flo/lint';

const outputName = 'SmartOrganizer-v3_6_7-DUPLICATE-KEY-FIX-TEST.flo';
const sourceArg = process.argv[2];
const supported = new Set(['418/571', '472/649', '420/575', '474/653']);

function stop(message: string): never {
  throw new Error('STOP: ' + message + '\nOriginal flow was not modified.');
}
if (!sourceArg || !sourceArg.toLowerCase().endsWith('.flo') || !existsSync(sourceArg)) {
  stop('Usage: npx tsx SmartOrganizer_v3_6_7_Fix_Duplicate_Key_Lookups.ts "C:\\path\\to\\v3_6_5-or-v3_6_6.flo"');
}
const input = resolve(sourceArg);
const output = join(dirname(input), outputName);
if (input.toLowerCase() === output.toLowerCase() || existsSync(output)) {
  stop('Refusing to overwrite output: ' + output);
}

const originalBytes = Buffer.from(readFileSync(input));
const original = toModel(new Uint8Array(originalBytes));
const structure = `${original.blocks.length}/${original.connections.length}`;
if (original.version !== 115 || !supported.has(structure)) {
  stop(`Unexpected baseline: v${original.version}, ${structure} blocks/connections. Expected v3.6.4, v3.6.5 or v3.6.6.`);
}
if (!originalBytes.equals(Buffer.from(fromModel(original)))) {
  stop('Input does not round-trip byte-for-byte through this AutomateWebBuilder checkout.');
}

const initialValidation = validateModel(original);
const initialLint = lintFlow(original);
if (initialValidation.length || initialLint.length) {
  stop('Input has model/lint findings:\n' + initialValidation.join('\n') + '\n' + formatFindings(initialLint));
}

function getBlock(model: typeof original, id: string, typeId: number): Block {
  const b = model.blocks.find(block => block.id === id);
  if (!b || b.typeId !== typeId) {
    stop(`#${id}: expected type ${typeId}, got ${b?.typeId ?? 'missing'}.`);
  }
  return b;
}
function readExpression(b: Block, property: string): string {
  if (fieldKind(b.typeId, property) !== 'expression') {
    stop(`#${b.id}.${property} is not an expression field.`);
  }
  const expr = b.raw[property];
  if (expr == null) stop(`#${b.id}.${property}: expression missing.`);
  return renderExpression(expr as never);
}

const targets = [
  {
    id: '294', typeId: 1055, field: 'value',
    pattern: /contains\(\s*dupSizeCounts\s*,\s*""\s*\+\+\s*dupBytes\s*\)/g,
    fixed: 'contains(dupSizeCounts, "" ++ dupBytes, "k")',
    description: 'increment count for each repeated size'
  },
  {
    id: '298', typeId: 1058, field: 'expression',
    pattern: /contains\(\s*dupSizeCounts\s*,\s*""\s*\+\+\s*dupBytes\s*\)/g,
    fixed: 'contains(dupSizeCounts, "" ++ dupBytes, "k")',
    description: 'allow same-size files through to SHA-256'
  },
  {
    id: '303', typeId: 1058, field: 'expression',
    pattern: /contains\(\s*dupHashes\s*,\s*dupDigest\s*\)/g,
    fixed: 'contains(dupHashes, dupDigest, "k")',
    description: 'recognize previously hashed identical content'
  }
] as const;

// Parse the flow twice: the pristine model is used for a reversible
// byte-identity proof. Avoid JSON.stringify on Automate's cyclic block graph.
const edited = toModel(new Uint8Array(originalBytes));
for (const target of targets) {
  const b = getBlock(edited, target.id, target.typeId);
  const oldExpression = readExpression(b, target.field);
  const hits = [...oldExpression.matchAll(target.pattern)].length;
  if (hits !== 1) {
    stop(`#${target.id}.${target.field}: expected one incorrect contains() call, got ${hits}: ${oldExpression}`);
  }
  const nextExpression = oldExpression.replace(target.pattern, target.fixed);
  if (nextExpression === oldExpression) stop(`#${target.id}: patch did not change expression.`);
  b.raw[target.field] = parseExpression(nextExpression);
  const rendered = readExpression(b, target.field);
  if (!rendered.includes(target.fixed)) {
    stop(`#${target.id}: parser did not retain key-lookup flag: ${rendered}`);
  }
  console.log(`#${target.id}: ${target.description}`);
}

function audit(stage: string, model: typeof original) {
  if (model.version !== 115 || `${model.blocks.length}/${model.connections.length}` !== structure) {
    stop(`${stage}: changed block/connection count or native version.`);
  }
  const invalid = validateModel(model);
  const findings = lintFlow(model);
  if (invalid.length || findings.length) {
    stop(`${stage}: ${invalid.length} model errors / ${findings.length} lint findings\n` +
      invalid.join('\n') + '\n' + formatFindings(findings));
  }
  console.log(`${stage}: ${model.blocks.length} blocks, ${model.connections.length} edges; 0 lint findings.`);
}
audit('Patched', edited);

const patchedBytes = Buffer.from(fromModel(edited));
const reloaded = toModel(new Uint8Array(patchedBytes));
audit('Export/reimport', reloaded);
if (!patchedBytes.equals(Buffer.from(fromModel(reloaded)))) {
  stop('New native file fails second byte-for-byte round-trip.');
}
for (const t of targets) {
  const v = readExpression(getBlock(reloaded, t.id, t.typeId), t.field);
  if (!v.includes(t.fixed)) stop(`Reload did not preserve patch #${t.id}.`);
}

// Strong preservation check: restore the three ORIGINAL expression nodes in
// a fresh reload of the patched file. Re-encoding must reproduce every byte
// of the original .flo; all other flow data must therefore be untouched.
const reverted = toModel(new Uint8Array(patchedBytes));
for (const t of targets) {
  const before = getBlock(original, t.id, t.typeId);
  const after = getBlock(reverted, t.id, t.typeId);
  after.raw[t.field] = before.raw[t.field];
}
const revertedBytes = Buffer.from(fromModel(reverted));
if (!originalBytes.equals(revertedBytes)) {
  stop('Preservation check failed: undoing the three changes did not recover the original .flo byte-for-byte.');
}

writeFileSync(output, patchedBytes, { flag: 'wx' });
console.log('\nSUCCESS:', output);
console.log(`Verified ${structure}: exactly 3 dictionary-key expressions changed; all other native bytes preserved.`);
console.log('TEST: scan the COMMON PARENT of your duplicate-containing folders. Review results; do not move important files.');
