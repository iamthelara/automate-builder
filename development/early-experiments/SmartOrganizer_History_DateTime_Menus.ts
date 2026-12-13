/**
 * Smart File Organizer Pro — readable date/time history journals and menus.
 * Input: the combined PRIMARY-STORAGE + NAMING-MENU-FIX native .flo
 *        (Automate v115, 127 blocks, 172 connections).
 * Output: SmartOrganizer-History-DateTime-TEST.flo next to the input.
 *
 * - New filenames: session_yyyy-MM-dd_HH-mm-ss_8hex.jsonl.
 * - Both History and Undo show short date/time labels instead of full paths.
 * - Newest timestamped files appear first; older UUID journals follow.
 * - Labels and selected file paths maintain the same index order.
 * - Old journals are not renamed, modified, migrated or deleted.
 * - Does not execute any file operations on a phone or PC.
 *
 * Execute from the AutomateWebBuilder repository root:
 *   .\node_modules\.bin\tsx.cmd .\SmartOrganizer_History_DateTime_Menus.ts "C:\path\SmartOrganizer-Primary-v1-NAMING-MENU-FIX.flo"
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import {
  toModel, fromModel, validateModel, createBlock, connect,
  type Block,
} from './src/flo/model';
import { parseExpression } from './src/flo/exprparse';
import { renderExpression, variableRef } from './src/flo/expr';
import { fieldKind } from './src/flo/blocks';
import { lintFlow, formatFindings } from './src/flo/lint';

const supplied = process.argv[2];
if (!supplied || !supplied.toLowerCase().endsWith('.flo') || !existsSync(supplied)) {
  throw new Error('Supply the combined PRIMARY-STORAGE + NAMING-MENU-FIX .flo path.');
}
const input = resolve(supplied);
const output = join(dirname(input), 'SmartOrganizer-History-DateTime-TEST.flo');
if (existsSync(output)) {
  throw new Error('Refusing to overwrite existing output: ' + output);
}

const source = Buffer.from(readFileSync(input));
const model = toModel(new Uint8Array(source));
if (model.version !== 115 || model.blocks.length !== 127 || model.connections.length !== 172) {
  throw new Error(`Expected native v115 / 127 blocks / 172 connections; received v${model.version} / ${model.blocks.length} / ${model.connections.length}.`);
}
if (!source.equals(Buffer.from(fromModel(model)))) {
  throw new Error('Input is not a byte-exact native round-trip. No output written.');
}

const view = (node: unknown) => node == null ? '' : renderExpression(node as never);
function one(type: number, test: (b: Block) => boolean, label: string): Block {
  const found = model.blocks.filter(b => b.typeId === type && test(b));
  if (found.length !== 1) throw new Error(`${label}: expected one block, found ${found.length}`);
  return found[0];
}
function setExpr(b: Block, key: string, value: string) {
  if (fieldKind(b.typeId, key) !== 'expression') {
    throw new Error(`Block ${b.id}.${key} is not an expression field.`);
  }
  b.raw[key] = parseExpression(value);
}
function setVar(b: Block, key: string, value: string) {
  if (fieldKind(b.typeId, key) !== 'variable') {
    throw new Error(`Block ${b.id}.${key} is not an output variable field.`);
  }
  b.raw[key] = variableRef(value);
}
function add(type: number, x: number, y: number,
             expressions: Record<string, string> = {},
             outputVars: Record<string, string> = {}): Block {
  const block = createBlock(model, type, x, y);
  for (const [key, value] of Object.entries(expressions)) setExpr(block, key, value);
  for (const [key, value] of Object.entries(outputVars)) setVar(block, key, value);
  return block;
}
function destination(b: Block, port: string): string | undefined {
  return model.connections.find(c => c.from === b.id && c.port === port)?.to;
}

// Require the correct, already-working baseline: primary storage and 3 naming modes.
const folders = model.blocks.filter(b => b.typeId === 1012 && view(b.raw.variable) === 'historyFolder');
if (folders.length !== 3 || folders.some(b =>
  view(b.raw.value) !== 'storage("primary", "SmartOrganizer/History")')) {
  throw new Error('This is not the PRIMARY-STORAGE-fixed baseline: expected three primary historyFolder expressions.');
}
const naming = one(1052, b => view(b.raw.title).includes('Filename style'), 'filename menu');
const namingChoices = view(naming.raw.choiceTitles);
if (!namingChoices.includes('Keep original filename') ||
    !namingChoices.includes('Name + date') ||
    !namingChoices.includes('Date + name')) {
  throw new Error('Use the combined NAMING-MENU-FIX version as input; its three-choice menu was not found.');
}

// Name each future session by creation timestamp (local phone time), with a
// short random suffix to avoid collisions between runs in the same second.
// 'session_' sorts after old lowercase hex UUID names in reverse lexical order.
const sessionId = one(1012, b => view(b.raw.variable) === 'sessionId', 'session identifier');
if (view(sessionId.raw.value) !== 'uuid4()') {
  throw new Error('Session identifier is no longer uuid4(); refusing to change an unknown naming scheme.');
}
const sessionExpr = String.raw`"session_" ++ dateFormat(Now, "yyyy-MM-dd_HH-mm-ss") ++ "_" ++ substr(uuid4(), 0, 8)`;
setExpr(sessionId, 'value', sessionExpr);

/** Insert the same safe display adapter after each File list block.
 * The sorted *paths* remain the source of truth for Undo/History selection;
 * only the visible choice titles are human-readable.
 */
function improveMenu(filesVar: string, chosenVar: string,
                     displayVar: string, entryVar: string, label: string) {
  const list = one(1064, b => view(b.raw.varFiles) === filesVar, `${label} file list`);
  const choice = one(1052, b => view(b.raw.varSelectedIndices) === chosenVar,
                     `${label} choice menu`);
  const oldNextId = destination(list, 'onComplete');
  if (!oldNextId || !model.blocks.some(b => b.id === oldNextId)) {
    throw new Error(`${label}: File list has no valid outgoing connection.`);
  }
  if (view(choice.raw.choiceTitles) !== filesVar) {
    throw new Error(`${label}: menu choices are not the expected ${filesVar} path array.`);
  }

  // Same folder prefix for all paths, so descending lexicographic sort puts
  // new session_YYYY-MM-DD files newest-first; old UUID journals remain below.
  const sortPaths = add(1012, list.x + 12, list.y + 5,
                        { value: `sort(${filesVar}, "r")` },
                        { variable: filesVar });
  const clearLabels = add(1012, list.x + 12, list.y + 11,
                          { value: '[]' }, { variable: displayVar });
  const loop = add(1073, list.x + 12, list.y + 17,
                   { container: filesVar }, { varEntryValue: entryVar });

  const fileName = `split(${entryVar}, "/")[-1]`;
  const validNewName = String.raw`^session_[0-9]{4}-[0-9]{2}-[0-9]{2}_[0-9]{2}-[0-9]{2}-[0-9]{2}_[0-9a-f]{8}\.jsonl$`;
  const readablePattern = String.raw`^session_([0-9]{4}-[0-9]{2}-[0-9]{2})_([0-9]{2})-([0-9]{2})-([0-9]{2})_[0-9a-f]{8}\.jsonl$`;
  const labelExpr =
    `matches(${fileName}, ${JSON.stringify(validNewName)}) != null ? ` +
    `replaceAll(${fileName}, ${JSON.stringify(readablePattern)}, "$1  $2:$3:$4") : ` +
    `"Older session  |  " ++ substr(${fileName}, 0, 8)`;

  const appendLabel = add(1009, list.x + 25, list.y + 17,
                          { value: labelExpr }, { varArray: displayVar });
  connect(model, list.id, 'onComplete', sortPaths.id);
  connect(model, sortPaths.id, 'onComplete', clearLabels.id);
  connect(model, clearLabels.id, 'onComplete', loop.id);
  connect(model, loop.id, 'onEachElement', appendLabel.id);
  connect(model, appendLabel.id, 'onComplete', loop.id);
  connect(model, loop.id, 'onComplete', oldNextId);
  setExpr(choice, 'choiceTitles', displayVar);
  setExpr(choice, 'sort', '0'); // Never re-sort labels independently of paths.
  console.log(`${label}: date/time labels and newest-first path sorting added.`);
}

improveMenu('undoHistoryFiles', 'undoHistoryChoice',
            'undoHistoryLabels', 'undoHistoryEntry', 'UNDO');
improveMenu('historyFiles', 'historySelection',
            'historyDisplayLabels', 'historyDisplayEntry', 'HISTORY');

const errors = validateModel(model);
if (errors.length) throw new Error('Model validation failed:\n' + errors.join('\n'));
const lint = lintFlow(model);
const lintErrors = lint.filter(f => f.severity === 'error');
if (lintErrors.length) throw new Error('Lint errors:\n' + formatFindings(lintErrors));
const encoded = Buffer.from(fromModel(model));
const reread = toModel(new Uint8Array(encoded));
if (reread.version !== 115 || reread.blocks.length !== 135 || reread.connections.length !== 182) {
  throw new Error(`Reload count mismatch: ${reread.blocks.length} blocks / ${reread.connections.length} connections (expected 135/182). No output saved.`);
}
const roundtrip = validateModel(reread);
if (roundtrip.length) throw new Error('Reload failed validation:\n' + roundtrip.join('\n'));
const afterLint = lintFlow(reread);
const afterErrors = afterLint.filter(f => f.severity === 'error');
if (afterErrors.length) throw new Error('Reload lint errors:\n' + formatFindings(afterErrors));
const savedSessions = reread.blocks.filter(b => b.typeId === 1012 && view(b.raw.variable) === 'sessionId');
if (savedSessions.length !== 1) throw new Error('Reload lost the session identifier.');
const rereadSession = savedSessions[0];
if (view(rereadSession.raw.value) !== sessionExpr) {
  throw new Error('Session date/time expression failed reload verification.');
}
// Existing original has the same journal-path logic: only the ID and menu display changed.
writeFileSync(output, encoded, { flag: 'wx' });
console.log('SUCCESS:', output);
console.log(`Native FLO v${reread.version}; ${reread.blocks.length} blocks; ${reread.connections.length} connections`);
console.log(`Lint: ${afterLint.filter(f => f.severity === 'error').length} errors, ${afterLint.filter(f => f.severity === 'warning').length} warnings`);
console.log('New journals: /storage/emulated/0/SmartOrganizer/History/session_YYYY-MM-DD_HH-mm-ss_8hex.jsonl');
console.log('Old UUID journals remain accessible, with abbreviated labels.');
console.log('Do not test Undo on important files until its runtime behavior is verified.');
