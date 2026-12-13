/**
 * Smart File Organizer Pro v3.6.2 — targeted native Automate FileExists fix.
 *
 * Input: user-created v3.6.1 .flo (353-block native flow).
 * Output: new v3.6.2 .flo beside input; never overwrites.
 *
 * Changes ONLY five new FileExists blocks added in v3.6 duplicate finder:
 * #292, #297, #306, #325, #331.
 * Sets continuity=0 (Proceed: Immediately) using a boxed integer.
 * Keeps every block ID, other field, and connection unchanged.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { toModel, fromModel, validateModel } from './src/flo/model';
import { fieldKind } from './src/flo/blocks';
import { integerBox, renderExpression } from './src/flo/expr';
import { lintFlow, formatFindings } from './src/flo/lint';

function requireOk(test: unknown, message: string): asserts test {
  if (!test) throw new Error(message + '; input FLO has NOT been modified');
}
const inputArg = process.argv[2];
requireOk(inputArg && inputArg.toLowerCase().endsWith('.flo') && existsSync(inputArg),
  'Usage: tsx SmartOrganizer_v3_6_2_ImmediateFileChecks.ts "C:\\...\\SmartOrganizer-v3_6_1-NONBLOCKING-TEST.flo"');
const input = resolve(inputArg);
const output = join(dirname(input), 'SmartOrganizer-v3_6_2-IMMEDIATE-CHECKS-TEST.flo');
requireOk(!existsSync(output), 'Refusing to overwrite ' + output);
const originalBytes = Buffer.from(readFileSync(input));
const model = toModel(new Uint8Array(originalBytes));
requireOk(model.version === 115, `Expected Automate native v115, got v${model.version}`);
requireOk(model.blocks.length === 353 && model.connections.length === 479,
  `Expected v3.6.1 with 353 blocks / 479 connections, found ${model.blocks.length}/${model.connections.length}`);
requireOk(originalBytes.equals(Buffer.from(fromModel(model))), 'Input is not byte-exact roundtrippable');
requireOk(fieldKind(1174, 'continuity') === 'integer', 'Unexpected File exists Proceed field schema');

const expected = new Map<string,string>([
  ['292', 'dupCurrent'],
  ['297', 'dupCurrent'],
  ['306', 'dupPlannedTarget'],
  ['325', 'dupMoveSource'],
  ['331', 'dupMoveTarget'],
]);
/**
 * Comparison-only serialization. Native Automate values include BigInt,
 * which the standard JSON.stringify cannot serialize. The source .flo is
 * never converted to JSON; snapshots are used only in preservation checks.
 */
function snapshot(value: unknown): string {
  return JSON.stringify(value, (_key, entry) =>
    typeof entry === 'bigint' ? { __nativeBigInt: entry.toString() } : entry);
}

const onlyOtherBlocks = model.blocks.filter(b => !expected.has(b.id))
  .map(b => [b.id, b.typeId, snapshot(b.raw)]);
const connectionsBefore = snapshot(model.connections);
const oldSnapshots = new Map<string,string>();
for (const [id, pathExpr] of expected) {
  const block = model.blocks.find(b => b.id === id);
  requireOk(block, 'Missing required block #' + id);
  requireOk(block.typeId === 1174, `Block #${id} is not File exists`);
  requireOk(block.raw.path != null && renderExpression(block.raw.path as never) === pathExpr,
    `Unexpected path in block #${id}`);
  requireOk(block.raw.continuity == null,
    `Block #${id} already defines a Proceed mode; refusing to replace existing behavior`);
  oldSnapshots.set(id, snapshot(block.raw));
  block.raw.continuity = integerBox(0); // Immediately: no wait for create/delete event.
  console.log(`#${id} File exists (${pathExpr}): Proceed = Immediately`);
}
requireOk(snapshot(model.connections) === connectionsBefore, 'Connections changed unexpectedly');
const actualOtherBlocks = model.blocks.filter(b => !expected.has(b.id))
  .map(b => [b.id, b.typeId, snapshot(b.raw)]);
requireOk(snapshot(actualOtherBlocks) === snapshot(onlyOtherBlocks), 'An unrelated block changed');
const issues = validateModel(model);
requireOk(issues.length === 0, 'Model validation failed: ' + issues.join('\n'));
const findings = lintFlow(model);
requireOk(findings.length === 0, 'Native lint not clean:\n' + formatFindings(findings));
const resultBytes = Buffer.from(fromModel(model));
const loaded = toModel(new Uint8Array(resultBytes));
requireOk(loaded.version === model.version, 'Reimport changed flow version');
requireOk(loaded.blocks.length === model.blocks.length, 'Reimport changed block count');
requireOk(snapshot(loaded.connections) === connectionsBefore, 'Reimport changed connections');
requireOk(validateModel(loaded).length === 0, 'Reimport validation failed');
requireOk(lintFlow(loaded).length === 0, 'Reimport lint has findings:\n' + formatFindings(lintFlow(loaded)));
for (const [id, pathExpr] of expected) {
  const b = loaded.blocks.find(b => b.id === id);
  requireOk(b && b.typeId === 1174 && b.raw.continuity != null,
    `Reimport dropped Proceed option for #${id}`);
  const rawAfter = { ...b.raw };
  delete rawAfter.continuity;
  requireOk(snapshot(rawAfter) === oldSnapshots.get(id),
    `Reimport changed other File exists fields on #${id}`);
}
requireOk(snapshot(loaded.blocks.filter(b=>!expected.has(b.id)).map(b=>[b.id,b.typeId,snapshot(b.raw)])) ===
  snapshot(onlyOtherBlocks), 'Reimport changed unrelated block fields');
writeFileSync(output, resultBytes, { flag: 'wx' });
console.log('\nSUCCESS:', output);
console.log('353 blocks, 479 edges unchanged; five File exists blocks explicitly Proceed: Immediately.');
console.log('0 lint errors / 0 warnings / 0 unreadable. Original v3.6.1 remains untouched.');
console.log('TEST ONLY: Start 01 using disposable files; cancel at final move preview.');
