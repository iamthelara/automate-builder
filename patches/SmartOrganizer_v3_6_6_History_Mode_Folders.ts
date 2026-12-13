/**
 * SmartOrganizer v3.6.6 — separate history/undo journals by menu mode.
 *
 * INPUT: native v3.6.5 (472 blocks / 649 links) OR v3.6.4
 *        (418 blocks / 571 links). Native Automate v115 only.
 * OUTPUT: SmartOrganizer-v3_6_6-HISTORY-MODE-FOLDERS-TEST.flo
 *
 * New journals:
 *   01 -> SmartOrganizer/History/01
 *   02 -> SmartOrganizer/History/02
 *   06 -> SmartOrganizer/History/06
 *
 * Undo and History first offer a mode chooser, then a mode-labeled list.
 * Old journals remain in SmartOrganizer/History; choose Legacy to access.
 * No Android file operations are executed here and input is never overwritten.
 * Test with disposable files and cancel before real moves.
 *
 * Run from AutomateWebBuilder directory:
 *   npx tsx .\SmartOrganizer_v3_6_6_History_Mode_Folders.ts "C:\path\flow.flo"
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { toModel, fromModel, validateModel, createBlock, connect, type Block } from './src/flo/model';
import { fieldKind } from './src/flo/blocks';
import { parseExpression } from './src/flo/exprparse';
import { renderExpression, variableRef } from './src/flo/expr';
import { lintFlow, formatFindings } from './src/flo/lint';

const inputArg = process.argv[2];
if (!inputArg || !inputArg.toLowerCase().endsWith('.flo') || !existsSync(inputArg)) {
  throw Error('Usage: npx tsx SmartOrganizer_v3_6_6_History_Mode_Folders.ts "C:\\path\\SmartOrganizer-v3_6_5-DIRECT-PRESETS-TEST.flo"');
}
const input = resolve(inputArg);
const output = join(dirname(input), 'SmartOrganizer-v3_6_6-HISTORY-MODE-FOLDERS-TEST.flo');
function stop(msg: string): never { throw Error('STOP: ' + msg + '; input .flo unchanged.'); }
if (input.toLowerCase() === output.toLowerCase() || existsSync(output)) {
  stop('Refusing to overwrite existing output: ' + output);
}
const raw = Buffer.from(readFileSync(input));
const m = toModel(new Uint8Array(raw));
const countsOK = (m.blocks.length === 472 && m.connections.length === 649) ||
                 (m.blocks.length === 418 && m.connections.length === 571);
if (m.version !== 115 || !countsOK) {
  stop(`Expected v115 mode-presets/direct-presets build (418/571 or 472/649); got v${m.version}, ${m.blocks.length} blocks/${m.connections.length} edges.`);
}
if (!raw.equals(Buffer.from(fromModel(m)))) stop('Source cannot round-trip byte-for-byte.');
const originalProblems = validateModel(m);
const originalFindings = lintFlow(m);
if (originalProblems.length || originalFindings.length) {
  stop('Input validation/lint is not clean:\n' + originalProblems.join('\n') + '\n' + formatFindings(originalFindings));
}
const firstBlocks = m.blocks.length;
const firstLinks = m.connections.length;
const show = (v: unknown): string => v == null ? '' : renderExpression(v as never);
function block(id: string, type: number): Block {
  const b = m.blocks.find(v => v.id === id);
  if (!b || b.typeId !== type) stop(`#${id}: expected block type ${type}, got ${b?.typeId ?? 'missing'}.`);
  return b;
}
function field(b: Block, key: string, value: string): void {
  if (fieldKind(b.typeId, key) !== 'expression') stop(`#${b.id}.${key}: unexpected field type.`);
  b.raw[key] = parseExpression(value);
}
function variable(b: Block, key: string, value: string): void {
  if (fieldKind(b.typeId, key) !== 'variable') stop(`#${b.id}.${key}: output variable schema mismatch.`);
  b.raw[key] = variableRef(value);
}
function add(type: number, x: number, y: number, exprs: Record<string,string>, vars: Record<string,string>): Block {
  const b = createBlock(m, type, x, y);
  for (const [name, value] of Object.entries(exprs)) field(b, name, value);
  for (const [name, value] of Object.entries(vars)) variable(b, name, value);
  return b;
}
function outgoing(from: string, port: string): string|undefined {
  return m.connections.find(e => e.from === from && e.port === port)?.to;
}
function link(from: string|Block, port: string, to: string|Block, expected?: string): void {
  const f = typeof from === 'string' ? from : from.id;
  const t = typeof to === 'string' ? to : to.id;
  const actual = outgoing(f, port);
  if (expected !== undefined && actual !== expected) {
    stop(`Expected #${f}.${port}->#${expected}, found #${actual ?? 'none'}.`);
  }
  if (expected === undefined && actual !== undefined) {
    stop(`#${f}.${port} unexpectedly connected to #${actual}.`);
  }
  connect(m, f, port, t);
}
const root = 'storage("primary", "SmartOrganizer/History")';
const scopes = '["01", "02", "06", "Legacy"]';
const modeChoices = '["01 | Organize files", "02 | Move & organize", "06 | Find duplicates", "Legacy | Older unclassified sessions"]';

// Source signatures: verify graph points before editing it.
for (const [id, type] of [
  ['13',1012], ['14',1012], ['15',1012], ['21',1066], ['37',1070], ['40',1070],
  ['319',1012], ['320',1066], ['321',1012], ['322',1012], ['333',1070], ['335',1070],
  ['67',1058], ['77',1012], ['78',1174], ['79',1064], ['80',1058], ['81',1052],
  ['82',1012], ['83',1069], ['84',1053], ['131',1009],
  ['262',1058], ['68',1012], ['69',1174], ['70',1064], ['71',1058], ['72',1052],
  ['73',1012], ['74',1069], ['75',1335], ['135',1009]
] as Array<[string,number]>) block(id,type);
for (const [from, port, to] of [
  ['67','onPositive','77'], ['77','onComplete','78'],
  ['262','onNegative','68'], ['68','onComplete','69'],
  ['14','onComplete','15'], ['319','onComplete','320'],
  ['81','onPositive','82'], ['72','onPositive','73']
]) if (outgoing(from,port)!==to) stop(`Baseline connection changed: #${from}.${port}.`);
for (const id of ['14','77','68','319']) {
  if (show(block(id,1012).raw.value) !== root) stop(`#${id}: history path already changed, wrong baseline.`);
}
for (const [id, expectedPath] of [
  ['15','historyFile'], ['322','dupJournalPath'], ['37','historyFile'], ['40','historyFile'],
  ['333','dupJournalPath'], ['335','dupJournalPath']
]) {
  const b = block(id, id==='15'||id==='322'?1012:1070);
  if (id==='15'||id==='322') {
    const required = id==='15' ? 'historyFolder ++ "/" ++ sessionId ++ ".jsonl"' : 'dupHistoryFolder ++ "/" ++ dupSessionId ++ ".jsonl"';
    if (show(b.raw.value)!==required) stop(`#${id}: journal path changed.`);
  } else if (show(b.raw.targetFile)!==expectedPath) stop(`#${id}: journal writer destination changed.`);
}

// New sorting sessions only. Keep existing native journal records unchanged.
field(block('14',1012), 'value', `${root} ++ (organizeAction = 0 ? "/01" : "/02")`);
field(block('319',1012), 'value', `${root} ++ "/06"`);

// Home option 03: choose which mode's sessions to undo.
const undoMode = add(1052, 1480, 70, {
  startActivity:'1', title:'"03 | Undo — Select mode"', choiceTitles:modeChoices,
  multiselect:'0', preselected:'[0]', sort:'0'
}, { varSelectedIndices:'undoHistoryMode' });
link('67','onPositive',undoMode,'77');
link(undoMode,'onPositive','77');
link(undoMode,'onNegative','2');
field(block('77',1012),'value',
  `${root} ++ (undoHistoryMode[0] = 0 ? "/01" : undoHistoryMode[0] = 1 ? "/02" : undoHistoryMode[0] = 2 ? "/06" : "")`);
field(block('81',1052),'title',
  '"03 | Undo — " ++ '+scopes+'[undoHistoryMode[0]] ++ " sessions"');
field(block('84',1053),'message',
  '"Selected mode: " ++ '+scopes+'[undoHistoryMode[0]] ++ "\\nJournal:\\n" ++ historyFile ++ "\\n\\nRestore completed moves in reverse order? Existing files will not be overwritten. Changed files may be skipped. Test on disposable files first."');

// Home option 04: choose history mode independently of 03.
const viewMode = add(1052, 1490, 160, {
  startActivity:'1', title:'"04 | View history — Select mode"', choiceTitles:modeChoices,
  multiselect:'0', preselected:'[0]', sort:'0'
}, { varSelectedIndices:'viewHistoryMode' });
link('262','onNegative',viewMode,'68');
link(viewMode,'onPositive','68');
link(viewMode,'onNegative','2');
field(block('68',1012),'value',
  `${root} ++ (viewHistoryMode[0] = 0 ? "/01" : viewHistoryMode[0] = 1 ? "/02" : viewHistoryMode[0] = 2 ? "/06" : "")`);
field(block('72',1052),'title',
  '"04 | History — " ++ '+scopes+'[viewHistoryMode[0]] ++ " sessions"');
field(block('75',1335),'message',
  '"No history journals found at:\\n" ++ historyFolder ++ "\\n\\nChoose another mode, or select Legacy for older sessions saved before mode folders existed."');

// Explicitly prefix session entries with the selected operation number.
// Old files in root can't reliably be classified 01 vs 02 by filename;
// however, their _dup_ filename marker can identify old 06 sessions.
const oldUndoLabel = show(block('131',1009).raw.value);
const oldViewLabel = show(block('135',1009).raw.value);
const undoModePrefix = '(undoHistoryMode[0] = 3 ? (contains(split(undoHistoryEntry, "/")[-1], "_dup_") ? "06 (Legacy)" : "Legacy (01/02 unknown)") : '+scopes+'[undoHistoryMode[0]])';
const viewModePrefix = '(viewHistoryMode[0] = 3 ? (contains(split(historyDisplayEntry, "/")[-1], "_dup_") ? "06 (Legacy)" : "Legacy (01/02 unknown)") : '+scopes+'[viewHistoryMode[0]])';
field(block('131',1009),'value', `${undoModePrefix} ++ "  |  " ++ (${oldUndoLabel})`);
field(block('135',1009),'value', `${viewModePrefix} ++ "  |  " ++ (${oldViewLabel})`);

// Native model integrity, before and after serialization.
const original = toModel(new Uint8Array(raw));
const oldMoveSignatures = original.blocks.filter(b=>b.typeId===1067)
  .map(b=>[b.id,show(b.raw.sourcePath),show(b.raw.targetPath),show(b.raw.recursive)].join('|'));
const newMoveSignatures = m.blocks.filter(b=>b.typeId===1067)
  .map(b=>[b.id,show(b.raw.sourcePath),show(b.raw.targetPath),show(b.raw.recursive)].join('|'));
if (oldMoveSignatures.join('\n')!==newMoveSignatures.join('\n')) {
  stop('Original file-moving instructions were modified unexpectedly.');
}
const allowedChanges = new Set(['14','319','77','81','84','68','72','75','131','135']);
const originalBlockById = new Map(original.blocks.map(b=>[b.id,b]));
for (const b of m.blocks) {
  if (allowedChanges.has(b.id) || !originalBlockById.has(b.id)) continue;
  const old = originalBlockById.get(b.id)!;
  const rawA = Object.entries(old.raw).map(([k,v])=>`${k}=${show(v)}`).sort().join('\n');
  const rawB = Object.entries(b.raw).map(([k,v])=>`${k}=${show(v)}`).sort().join('\n');
  if (rawA!==rawB) stop(`Unexpected change to #${b.id}.`);
}
function audit(label:string, candidate: typeof m) {
  if (candidate.version!==115 || candidate.blocks.length!==firstBlocks+2 ||
      candidate.connections.length!==firstLinks+4) stop(`${label}: unexpected block/edge counts.`);
  const problems=validateModel(candidate), findings=lintFlow(candidate);
  if (problems.length || findings.length) {
    stop(`${label}: ${problems.join('; ')} ${formatFindings(findings)}`);
  }
  const byFrom=new Map<string,string[]>();
  for (const c of candidate.connections) {
    if(!byFrom.has(c.from))byFrom.set(c.from,[]);
    byFrom.get(c.from)!.push(c.to);
  }
  const seen=new Set<string>(), queue=['1'];
  while (queue.length) {
    const id=queue.pop()!;
    if(seen.has(id))continue;
    seen.add(id);
    for(const dest of byFrom.get(id)??[])if(!seen.has(dest))queue.push(dest);
  }
  const unreachable=candidate.blocks.filter(b=>!seen.has(b.id)).map(b=>b.id);
  if (unreachable.length) stop(`${label}: unreachable blocks ${unreachable.join(', ')}`);
  console.log(`${label}: ${candidate.blocks.length} blocks, ${candidate.connections.length} edges, ${seen.size} reachable, 0 lint findings.`);
}
audit('Patched',m);
const built=Buffer.from(fromModel(m));
const reloaded=toModel(new Uint8Array(built));
audit('Export/reimport',reloaded);
if(!built.equals(Buffer.from(fromModel(reloaded))))stop('New .flo output is not byte-stable.');
if (existsSync(output)) stop('Output appeared while building.');
writeFileSync(output,built,{flag:'wx'});
console.log('\nSUCCESS:',output);
console.log('New journals: History/01, History/02, History/06.');
console.log('Undo (03) and History (04): choose mode, then see mode-tagged sessions.');
console.log('Legacy root journals remain accessible and are never moved.');
console.log('TEST ONLY: disposable files; cancel before final move preview.');
