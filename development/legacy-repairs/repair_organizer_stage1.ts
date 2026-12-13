/**
 * Smart File Organizer Pro - Stage 1 conservative repairs.
 * Run at repository root: npx tsx repair_organizer_stage1.ts "C:\\...\\Smart-Organizer-Original-v115.flo"
 * Output is adjacent to input, named Smart-Organizer-Stage1-TEST.flo.
 * NEVER run this on valuable phone files until tested with disposable sample folder.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { toModel, fromModel, connect, validateModel } from './src/flo/model';
import { parseExpression } from './src/flo/exprparse';
import { fieldKind } from './src/flo/blocks';

const inputPath = process.argv[2];
if (!inputPath) throw new Error('Usage: npx tsx repair_organizer_stage1.ts "C:\\path\\flow.flo"');
const original = new Uint8Array(readFileSync(resolve(inputPath)));
const model = toModel(original);
const same = Buffer.from(fromModel(model));
if (!Buffer.from(original).equals(same)) {
  throw new Error('STOP: original does not round-trip byte-for-byte. No changes written.');
}
const byId = new Map(model.blocks.map(b => [b.id, b]));
function get(id: string, typeId: number) {
  const b = byId.get(id);
  if (!b || b.typeId !== typeId) throw new Error(`STOP: expected block #${id} to be type ${typeId}, got ${b?.typeId ?? 'missing'}`);
  return b;
}
function edge(from: string, port: string): string | undefined {
  return model.connections.find(c => c.from === from && c.port === port)?.to;
}
function connectSafely(from: string, port: string, expected: string | undefined, to: string) {
  const previous = edge(from, port);
  if (previous !== expected) throw new Error(`STOP: #${from}.${port} unexpectedly points to #${previous}, expected #${expected}`);
  connect(model, from, port, to);
}
// Only modify the exact 68-block source structure previously analyzed.
if (model.blocks.length !== 68 || model.version !== 115) throw new Error('STOP: input does not match expected 68-block v115 flow.');
get('28',1073); // File processing loop
get('25',1012); // isExcluded=0
get('26',1073); // per-file exclusion loop
get('54',1012); // plannedCount after file loop
get('69',1070); // COMPLETED journal write
get('12',1053); // exclude confirm
get('13',1052); // excluded folder choice
// Existing #28 DO must process *each file*. Previously incorrectly jumped to #54, the after-loop preview.
// The OK port is currently empty; connect it to #54 after the loop completes.
if (edge('28','onComplete') !== undefined) throw new Error('STOP: #28 OK unexpectedly occupied; no output.');
connectSafely('28','onEachElement','54','25');
connect(model, '28', 'onComplete', '54');
if (edge('25','onComplete') !== '26') throw new Error('STOP: #25 must lead to exclusion loop #26.');
// Preserve history as append-only, rather than replacing the pending record with completed record.
const appendKind = fieldKind(1070, 'append');
if (appendKind !== 'expression') throw new Error(`STOP: unexpected FileWrite.append type ${appendKind}`);
get('69',1070).raw.append = parseExpression('1');
// Show the two exclusion dialogs as windows; supply actual choices to the choice dialog.
for (const id of ['12','13']) {
  const block = get(id, id === '12' ? 1053 : 1052);
  if (fieldKind(block.typeId, 'startActivity') !== 'expression') throw new Error('Unexpected startActivity field kind');
  block.raw.startActivity = parseExpression('1');
}
if (fieldKind(1052,'choiceTitles') !== 'expression') throw new Error('Unexpected choiceTitles kind');
get('13',1052).raw.choiceTitles = parseExpression('directoryPaths');
// Respect the user's runtime recursion selection for files to be sorted.
get('24',1064);
if (fieldKind(1064,'recursive') !== 'expression') throw new Error('Unexpected FileList.recursive kind');
get('24',1064).raw.recursive = parseExpression('recursiveMode');

const issues = validateModel(model);
if (issues.length) throw new Error('STOP: validation failed; no output written.\n' + issues.join('\n'));
const updated = Buffer.from(fromModel(model));
const reload = toModel(new Uint8Array(updated));
if (reload.blocks.length !== model.blocks.length || reload.connections.length !== model.connections.length) {
  throw new Error('STOP: save/reload structural mismatch; no output written.');
}
const output = join(dirname(resolve(inputPath)), 'Smart-Organizer-Stage1-TEST.flo');
writeFileSync(output, updated);
console.log(`PASS: original byte-exact round-trip (${original.length} bytes)`);
console.log(`PASS: saved/reloaded ${reload.blocks.length} blocks, ${reload.connections.length} connections`);
console.log(`Stage 1 output: ${output}`);
console.log('WARNING: Undo/History are NOT implemented. Test only with disposable files.');
